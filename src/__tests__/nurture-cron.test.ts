import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { makeSupabase, type Call } from './helpers/supabase-mock';

const mocks = vi.hoisted(() => ({
  sendNurtureEmail: vi.fn(),
  supabase: null as unknown,
}));

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => mocks.supabase }));
vi.mock('@/lib/email/resend', () => ({
  sendNurtureEmail: mocks.sendNurtureEmail,
  getNextSendDate: () => new Date('2030-01-01T00:00:00Z'),
}));
vi.mock('@/lib/logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

import { GET } from '@/app/api/cron/nurture/route';

function req(auth = 'Bearer secret') {
  return new NextRequest('http://localhost/api/cron/nurture', { headers: { authorization: auth } });
}

function row(over: Record<string, unknown>) {
  return {
    id: 'n1',
    health_check_id: null,
    email: 'a@b.dk',
    name: null,
    sequence_step: 0,
    score_level: 'yellow',
    issue_count: 3,
    consented_marketing_at: null,
    ...over,
  };
}

function setup(claimed: unknown[], healthChecks: unknown[] = []) {
  const s = makeSupabase(
    (call: Call) => {
      if (call.table === 'health_checks') return { data: healthChecks };
      return {};
    },
    (name) => (name === 'claim_nurture_batch' ? { data: claimed } : {})
  );
  mocks.supabase = s.client;
  return s;
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CRON_SECRET = 'secret';
  mocks.sendNurtureEmail.mockResolvedValue(undefined);
});

describe('nurture cron', () => {
  it('rejects requests without the cron secret', async () => {
    setup([]);
    const res = await GET(req('Bearer wrong'));
    expect(res.status).toBe(401);
  });

  it('claims atomically through the claim_nurture_batch RPC with a stuck-row timeout', async () => {
    const s = setup([]);
    await GET(req());
    expect(s.rpcCalls).toHaveLength(1);
    expect(s.rpcCalls[0].name).toBe('claim_nurture_batch');
    expect(s.rpcCalls[0].args).toMatchObject({ batch_size: 50, stuck_minutes: 15 });
  });

  it('sends to a row with its own marketing consent', async () => {
    const s = setup([row({ consented_marketing_at: '2026-12-01T10:00:00Z' })]);
    const res = await GET(req());
    expect(await res.json()).toMatchObject({ sent: 1, skipped: 0 });
    expect(mocks.sendNurtureEmail).toHaveBeenCalledTimes(1);
    const finalUpdate = s.calls.filter((c) => c.table === 'nurture_emails' && c.op === 'update').pop()!;
    expect(finalUpdate.payload).toMatchObject({ sequence_step: 1, processing: false, processing_started_at: null });
  });

  it('sends when only the linked health check carries the marketing consent', async () => {
    setup(
      [row({ health_check_id: 'hc-1' })],
      [{ id: 'hc-1', email: 'a@b.dk', report: null, overall_score: 'red', payment_status: 'free', consented_marketing_at: '2026-12-01T10:00:00Z' }]
    );
    const res = await GET(req());
    expect(await res.json()).toMatchObject({ sent: 1 });
  });

  it('never sends without marketing consent, even if the claim returned the row', async () => {
    const s = setup(
      [row({ health_check_id: 'hc-1' })],
      [{ id: 'hc-1', email: 'a@b.dk', report: null, overall_score: 'red', payment_status: 'free', consented_marketing_at: null }]
    );
    const res = await GET(req());
    expect(await res.json()).toMatchObject({ sent: 0, skipped: 1 });
    expect(mocks.sendNurtureEmail).not.toHaveBeenCalled();
    const upd = s.calls.find((c) => c.table === 'nurture_emails' && c.op === 'update')!;
    expect(upd.payload).toMatchObject({ completed: true, processing: false });
  });

  it('returns 500 when the claim RPC fails', async () => {
    const s = makeSupabase(() => ({}), () => ({ error: { message: 'rpc down' } }));
    mocks.supabase = s.client;
    const res = await GET(req());
    expect(res.status).toBe(500);
  });
});
