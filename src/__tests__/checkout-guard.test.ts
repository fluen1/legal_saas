import { describe, it, expect } from 'vitest';
import { validateCheckoutRequest } from '@/lib/stripe/checkout-guard';

describe('validateCheckoutRequest', () => {
  const now = new Date('2026-12-01T10:00:00.000Z');

  it('afviser køb uden samtykke', () => {
    const r = validateCheckoutRequest({ tier: 'full' }, now);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(400);
  });

  it('afviser samtykke der ikke er præcis true', () => {
    expect(validateCheckoutRequest({ tier: 'full', withdrawalConsent: 'true' }, now).ok).toBe(false);
  });

  it('afviser premium så længe PREMIUM_ENABLED er false', () => {
    const r = validateCheckoutRequest({ tier: 'premium', withdrawalConsent: true }, now);
    expect(r.ok).toBe(false);
  });

  it('afviser ukendt tier', () => {
    expect(validateCheckoutRequest({ tier: 'x', withdrawalConsent: true }, now).ok).toBe(false);
  });

  it('accepterer full med samtykke og returnerer tidspunkt', () => {
    const r = validateCheckoutRequest({ tier: 'full', withdrawalConsent: true }, now);
    expect(r).toEqual({ ok: true, consentAt: '2026-12-01T10:00:00.000Z' });
  });
});
