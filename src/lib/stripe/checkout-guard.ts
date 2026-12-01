import { PREMIUM_ENABLED } from '@/config/features';

export type CheckoutGuardResult =
  | { ok: true; consentAt: string }
  | { ok: false; status: number; error: string };

/**
 * Validerer tier og forbrugerens udtrykkelige samtykke (forbrugeraftaleloven § 18, stk. 2, nr. 13)
 * før en Stripe-session oprettes. Tidspunktet for samtykket returneres til logning.
 */
export function validateCheckoutRequest(
  body: { tier?: string; withdrawalConsent?: unknown },
  now: Date = new Date()
): CheckoutGuardResult {
  if (body.tier !== 'full' && body.tier !== 'premium') {
    return { ok: false, status: 400, error: 'Ugyldig pakke' };
  }
  if (body.tier === 'premium' && !PREMIUM_ENABLED) {
    return { ok: false, status: 400, error: 'Pakken er ikke tilgængelig' };
  }
  if (body.withdrawalConsent !== true) {
    return {
      ok: false,
      status: 400,
      error:
        'Du skal give samtykke til øjeblikkelig levering og anerkende, at fortrydelsesretten bortfalder, før du kan betale',
    };
  }
  return { ok: true, consentAt: now.toISOString() };
}
