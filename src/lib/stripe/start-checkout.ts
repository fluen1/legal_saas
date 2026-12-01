export interface StartCheckoutParams {
  healthCheckId: string;
  tier: 'full' | 'premium';
  consentB2b: boolean;
  consentWaiver: boolean;
}

export type StartCheckoutResult =
  | { ok: true; checkoutUrl: string }
  | { ok: false; error: string };

/**
 * Klient-side kald til checkout. Sender kun id, pakke og samtykker;
 * success/cancel-URL'er bygges på serveren.
 */
export async function startCheckout(params: StartCheckoutParams): Promise<StartCheckoutResult> {
  try {
    const res = await fetch('/api/stripe/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json().catch(() => ({}));
    if (data.checkoutUrl) return { ok: true, checkoutUrl: data.checkoutUrl };
    return { ok: false, error: data.error || 'Kunne ikke oprette betalingslink.' };
  } catch {
    return { ok: false, error: 'Netværksfejl — prøv igen.' };
  }
}
