import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { makeSupabase, type Call, type Result } from './helpers/supabase-mock';

const mocks = vi.hoisted(() => ({
  sessionsCreate: vi.fn(),
  supabase: null as unknown,
  premium: { value: false },
}));

vi.mock('@/lib/stripe/client', () => ({
  getStripe: () => ({ checkout: { sessions: { create: mocks.sessionsCreate } } }),
}));
vi.mock('@/lib/stripe/config', () => ({
  STRIPE_PRICES: { full_report: 'price_full', premium_report: 'price_premium', ltd: '' },
}));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => mocks.supabase }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: () => null }));
vi.mock('@/config/features', () => ({
  get PREMIUM_ENABLED() {
    return mocks.premium.value;
  },
}));
vi.mock('@/lib/logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  requireEnv: () => 'x',
}));

import { POST } from '@/app/api/stripe/checkout/route';
import { buildCheckoutUrls } from '@/lib/stripe/checkout-urls';

const ID = '123e4567-e89b-12d3-a456-426614174000';

function req(body: Record<string, unknown>) {
  return new NextRequest('http://localhost/api/stripe/checkout', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });
}

const validBody = { healthCheckId: ID, tier: 'full', consentB2b: true, consentWaiver: true };

function setup(opts: { check?: Result; consentUpdate?: Result } = {}) {
  const s = makeSupabase((call: Call) => {
    if (call.op === 'select') return opts.check ?? { data: { id: ID, email: 'a@b.dk', payment_status: 'free' } };
    if (call.op === 'update' && call.payload && 'b2b_confirmed_at' in (call.payload as object)) {
      return opts.consentUpdate ?? {};
    }
    return {};
  });
  mocks.supabase = s.client;
  return s;
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.STRIPE_SECRET_KEY = 'sk_test_x';
  process.env.NEXT_PUBLIC_APP_URL = 'https://app.example.dk/';
  mocks.premium.value = false;
  mocks.sessionsCreate.mockResolvedValue({ id: 'cs_1', url: 'https://checkout.stripe.com/c/cs_1' });
});

describe('POST /api/stripe/checkout', () => {
  it('rejects missing consents with 400 and creates no session', async () => {
    setup();
    for (const body of [
      { ...validBody, consentB2b: false },
      { ...validBody, consentWaiver: undefined },
      { healthCheckId: ID, tier: 'full' },
    ]) {
      const res = await POST(req(body));
      expect(res.status).toBe(400);
    }
    expect(mocks.sessionsCreate).not.toHaveBeenCalled();
  });

  it('rejects the premium tier while PREMIUM_ENABLED is false', async () => {
    setup();
    const res = await POST(req({ ...validBody, tier: 'premium' }));
    expect(res.status).toBe(400);
    expect(mocks.sessionsCreate).not.toHaveBeenCalled();
  });

  it('allows the premium tier when enabled', async () => {
    mocks.premium.value = true;
    setup();
    const res = await POST(req({ ...validBody, tier: 'premium' }));
    expect(res.status).toBe(200);
    expect(mocks.sessionsCreate.mock.calls[0][0].line_items[0].price).toBe('price_premium');
  });

  it('rejects an already paid report with 409', async () => {
    setup({ check: { data: { id: ID, email: 'a@b.dk', payment_status: 'paid' } } });
    const res = await POST(req(validBody));
    expect(res.status).toBe(409);
    expect(mocks.sessionsCreate).not.toHaveBeenCalled();
  });

  it('rejects a non-uuid id', async () => {
    setup();
    const res = await POST(req({ ...validBody, healthCheckId: 'abc' }));
    expect(res.status).toBe(400);
  });

  it('builds URLs server-side, ignores client URLs, passes an idempotency key and records consents', async () => {
    const s = setup();
    const res = await POST(
      req({ ...validBody, successUrl: 'https://evil.example/x', cancelUrl: 'https://evil.example/y' })
    );
    expect(res.status).toBe(200);
    expect((await res.json()).checkoutUrl).toBe('https://checkout.stripe.com/c/cs_1');

    const [params, options] = mocks.sessionsCreate.mock.calls[0];
    expect(params.success_url).toBe(`https://app.example.dk/helbredstjek/resultat?id=${ID}&paid=true`);
    expect(params.cancel_url).toBe(`https://app.example.dk/helbredstjek/resultat?id=${ID}`);
    expect(options.idempotencyKey).toContain(ID);

    const consentUpdate = s.calls.find(
      (c) => c.op === 'update' && 'b2b_confirmed_at' in (c.payload as object)
    )!;
    expect(consentUpdate.payload).toMatchObject({
      b2b_confirmed_at: expect.any(String),
      waiver_accepted_at: expect.any(String),
      consent_text_version: expect.any(String),
    });
  });

  it('does not leak error.message to the client', async () => {
    setup();
    mocks.sessionsCreate.mockRejectedValue(new Error('secret stripe internals'));
    const res = await POST(req(validBody));
    expect(res.status).toBe(500);
    const text = JSON.stringify(await res.json());
    expect(text).not.toContain('secret stripe internals');
  });

  it('fails with 500 and no session when consents cannot be stored', async () => {
    setup({ consentUpdate: { error: { message: 'db' } } });
    const res = await POST(req(validBody));
    expect(res.status).toBe(500);
    expect(mocks.sessionsCreate).not.toHaveBeenCalled();
  });
});

describe('buildCheckoutUrls', () => {
  it('uses NEXT_PUBLIC_APP_URL without trailing slash and only the id', () => {
    expect(buildCheckoutUrls('abc', 'https://x.dk///')).toEqual({
      successUrl: 'https://x.dk/helbredstjek/resultat?id=abc&paid=true',
      cancelUrl: 'https://x.dk/helbredstjek/resultat?id=abc',
    });
  });

  it('falls back to the canonical site URL', () => {
    expect(buildCheckoutUrls('abc', '').successUrl.startsWith('https://www.retsklar.dk/')).toBe(true);
  });
});
