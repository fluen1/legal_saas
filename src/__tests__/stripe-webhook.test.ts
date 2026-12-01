import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { makeSupabase, type Call, type Result } from './helpers/supabase-mock';

const mocks = vi.hoisted(() => ({
  constructEvent: vi.fn(),
  sendPurchaseEmail: vi.fn(),
  sendAdminAlert: vi.fn(),
  supabase: null as unknown,
}));

vi.mock('@/lib/stripe/client', () => ({
  getStripe: () => ({ webhooks: { constructEvent: mocks.constructEvent } }),
}));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => mocks.supabase }));
vi.mock('@/lib/email/resend', () => ({ sendPurchaseEmail: mocks.sendPurchaseEmail }));
vi.mock('@/lib/email/admin-alert', () => ({ sendAdminAlert: mocks.sendAdminAlert }));
vi.mock('@/lib/logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  requireEnv: () => 'whsec_test',
}));

import { POST } from '@/app/api/stripe/webhook/route';

function req(signature: string | null = 'sig') {
  return new NextRequest('http://localhost/api/stripe/webhook', {
    method: 'POST',
    body: '{}',
    headers: signature ? { 'stripe-signature': signature } : {},
  });
}

type Rules = Partial<{
  eventInsert: Result;
  healthUpdate: Result;
  nurtureUpdate: Result;
}>;

function setup(rules: Rules = {}) {
  const s = makeSupabase((call: Call) => {
    if (call.table === 'stripe_events' && call.op === 'insert') return rules.eventInsert ?? {};
    if (call.table === 'health_checks' && call.op === 'update') return rules.healthUpdate ?? { data: [] };
    if (call.table === 'nurture_emails') return rules.nurtureUpdate ?? {};
    return {};
  });
  mocks.supabase = s.client;
  return s;
}

const completedEvent = {
  id: 'evt_1',
  type: 'checkout.session.completed',
  data: {
    object: {
      id: 'cs_1',
      payment_status: 'paid',
      payment_intent: 'pi_1',
      amount_total: 49900,
      metadata: { healthCheckId: 'hc-1', tier: 'full' },
    },
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.sendAdminAlert.mockResolvedValue(undefined);
  mocks.sendPurchaseEmail.mockResolvedValue(undefined);
  mocks.constructEvent.mockReturnValue(completedEvent);
});

describe('stripe webhook', () => {
  it('rejects a missing signature header with 400', async () => {
    setup();
    const res = await POST(req(null));
    expect(res.status).toBe(400);
  });

  it('rejects a bad signature with 400 and touches no data', async () => {
    const s = setup();
    mocks.constructEvent.mockImplementation(() => {
      throw new Error('No signatures found matching');
    });
    const res = await POST(req('bad'));
    expect(res.status).toBe(400);
    expect(s.calls).toHaveLength(0);
  });

  it('marks paid, emails receipt once and stops nurture on an actual transition', async () => {
    const s = setup({ healthUpdate: { data: [{ id: 'hc-1', email: 'a@b.dk' }] } });
    const res = await POST(req());
    expect(res.status).toBe(200);

    const update = s.calls.find((c) => c.table === 'health_checks' && c.op === 'update')!;
    expect(update.payload).toMatchObject({ payment_status: 'paid', tier: 'full', stripe_payment_intent_id: 'pi_1' });
    // Betinget: kun free/pending kan blive paid
    expect(update.filters).toContainEqual(['in', 'payment_status', ['free', 'pending']]);
    expect(mocks.sendPurchaseEmail).toHaveBeenCalledTimes(1);
    expect(mocks.sendPurchaseEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'a@b.dk', reportId: 'hc-1', tier: 'full', amount: 499 })
    );
    expect(s.calls.some((c) => c.table === 'nurture_emails' && c.op === 'update')).toBe(true);
  });

  it('sends no receipt when the row was already paid (no transition)', async () => {
    setup({ healthUpdate: { data: [] } });
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(mocks.sendPurchaseEmail).not.toHaveBeenCalled();
  });

  it('returns 200 without processing on a duplicate event id', async () => {
    const s = setup({ eventInsert: { error: { code: '23505', message: 'duplicate key' } } });
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ duplicate: true });
    expect(s.calls.some((c) => c.table === 'health_checks')).toBe(false);
    expect(mocks.sendPurchaseEmail).not.toHaveBeenCalled();
  });

  it('returns 500 and releases the event claim when the DB update fails', async () => {
    const s = setup({ healthUpdate: { error: { message: 'boom' } } });
    const res = await POST(req());
    expect(res.status).toBe(500);
    expect(mocks.sendPurchaseEmail).not.toHaveBeenCalled();
    // Reservationen slettes, så Stripes genforsøg behandles
    expect(s.calls.some((c) => c.table === 'stripe_events' && c.op === 'delete')).toBe(true);
  });

  it('returns 500 when the event claim itself cannot be stored', async () => {
    setup({ eventInsert: { error: { code: '08006', message: 'connection' } } });
    const res = await POST(req());
    expect(res.status).toBe(500);
  });

  it('sets refunded on a fully refunded charge', async () => {
    mocks.constructEvent.mockReturnValue({
      id: 'evt_r',
      type: 'charge.refunded',
      data: { object: { payment_intent: 'pi_1', refunded: true, amount_refunded: 49900, currency: 'dkk' } },
    });
    const s = setup({ healthUpdate: { data: [{ id: 'hc-1', email: 'a@b.dk' }] } });
    const res = await POST(req());
    expect(res.status).toBe(200);
    const update = s.calls.find((c) => c.table === 'health_checks' && c.op === 'update')!;
    expect(update.payload).toEqual({ payment_status: 'refunded' });
    expect(update.filters).toContainEqual(['eq', 'stripe_payment_intent_id', 'pi_1']);
    expect(update.filters).toContainEqual(['eq', 'payment_status', 'paid']);
  });

  it('does not change status on a partial refund', async () => {
    mocks.constructEvent.mockReturnValue({
      id: 'evt_pr',
      type: 'charge.refunded',
      data: { object: { payment_intent: 'pi_1', refunded: false, amount_refunded: 1000, currency: 'dkk' } },
    });
    const s = setup();
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(s.calls.some((c) => c.table === 'health_checks')).toBe(false);
  });

  it('sets disputed and alerts the owner on a dispute', async () => {
    mocks.constructEvent.mockReturnValue({
      id: 'evt_d',
      type: 'charge.dispute.created',
      data: { object: { payment_intent: 'pi_1', reason: 'fraudulent', amount: 49900, currency: 'dkk' } },
    });
    const s = setup({ healthUpdate: { data: [{ id: 'hc-1', email: 'a@b.dk' }] } });
    const res = await POST(req());
    expect(res.status).toBe(200);
    const update = s.calls.find((c) => c.table === 'health_checks' && c.op === 'update')!;
    expect(update.payload).toEqual({ payment_status: 'disputed' });
    expect(mocks.sendAdminAlert).toHaveBeenCalledWith(expect.stringContaining('DISPUTE'), expect.any(String));
  });

  it('returns 500 when the refund update fails so Stripe retries', async () => {
    mocks.constructEvent.mockReturnValue({
      id: 'evt_rf',
      type: 'charge.refunded',
      data: { object: { payment_intent: 'pi_1', refunded: true, amount_refunded: 49900, currency: 'dkk' } },
    });
    setup({ healthUpdate: { error: { message: 'down' } } });
    const res = await POST(req());
    expect(res.status).toBe(500);
  });
});
