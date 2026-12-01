import { NextRequest, NextResponse } from 'next/server';
import { getStripe } from '@/lib/stripe/client';
import { STRIPE_PRICES } from '@/lib/stripe/config';
import { buildCheckoutUrls, isUuid } from '@/lib/stripe/checkout-urls';
import { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';
import { PREMIUM_ENABLED } from '@/config/features';
import { CONSENT_TEXT_VERSION } from '@/config/consent';
import { rateLimit } from '@/lib/rate-limit';

interface CheckoutRequestBody {
  healthCheckId?: unknown;
  tier?: unknown;
  consentB2b?: unknown;
  consentWaiver?: unknown;
}

const log = createLogger('Stripe');

// Stripe-sessioner udløber efter 24 timer; en halv times vindue gør gentagne
// klik idempotente uden at binde kunden til en forældet session.
const IDEMPOTENCY_WINDOW_MS = 30 * 60 * 1000;

export async function POST(request: NextRequest) {
  try {
    const limited = rateLimit(request, { maxRequests: 10, windowMs: 60_000, prefix: 'stripe-checkout' });
    if (limited) return limited;

    if (!process.env.STRIPE_SECRET_KEY) {
      log.error('STRIPE_SECRET_KEY is not set');
      return NextResponse.json({ error: 'Betalingssystem ikke konfigureret' }, { status: 503 });
    }

    let body: CheckoutRequestBody;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Ugyldig forespørgsel' }, { status: 400 });
    }

    const { healthCheckId, tier } = body;

    if (!isUuid(healthCheckId) || (tier !== 'full' && tier !== 'premium')) {
      return NextResponse.json({ error: 'Manglende eller ugyldige parametre' }, { status: 400 });
    }

    if (tier === 'premium' && !PREMIUM_ENABLED) {
      return NextResponse.json({ error: 'Denne pakke er ikke tilgængelig' }, { status: 400 });
    }

    if (body.consentB2b !== true || body.consentWaiver !== true) {
      return NextResponse.json(
        { error: 'Du skal bekræfte erhvervskøb og acceptere vilkårene for at fortsætte' },
        { status: 400 }
      );
    }

    const priceId = tier === 'premium' ? STRIPE_PRICES.premium_report : STRIPE_PRICES.full_report;
    if (!priceId) {
      log.error(`Missing price ID for tier "${tier}"`);
      return NextResponse.json({ error: 'Pris ikke konfigureret for denne pakke' }, { status: 503 });
    }

    const supabase = createAdminClient();
    const { data: check, error: fetchError } = await supabase
      .from('health_checks')
      .select('id, email, payment_status')
      .eq('id', healthCheckId)
      .single();

    if (fetchError || !check) {
      log.error('Health check not found:', fetchError);
      return NextResponse.json({ error: 'Helbredstjek ikke fundet' }, { status: 404 });
    }

    if (check.payment_status === 'paid') {
      return NextResponse.json({ error: 'Rapporten er allerede betalt' }, { status: 409 });
    }

    // Samtykker registreres server-side med serverens tidsstempel, før betalingen startes.
    const now = new Date().toISOString();
    const { error: consentError } = await supabase
      .from('health_checks')
      .update({
        b2b_confirmed_at: now,
        waiver_accepted_at: now,
        consent_text_version: CONSENT_TEXT_VERSION,
      })
      .eq('id', healthCheckId);

    if (consentError) {
      log.error('Could not record consents:', consentError);
      return NextResponse.json({ error: 'Kunne ikke oprette betaling' }, { status: 500 });
    }

    const { successUrl, cancelUrl } = buildCheckoutUrls(healthCheckId);
    const idempotencyKey = `checkout:${healthCheckId}:${tier}:${Math.floor(Date.now() / IDEMPOTENCY_WINDOW_MS)}`;

    log.info(`Creating checkout session: tier=${tier}, healthCheckId=${healthCheckId}`);

    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create(
      {
        mode: 'payment',
        payment_method_types: ['card'],
        customer_email: check.email,
        line_items: [{ price: priceId, quantity: 1 }],
        metadata: { healthCheckId, tier },
        success_url: successUrl,
        cancel_url: cancelUrl,
      },
      { idempotencyKey }
    );

    const { error: sessionUpdateError } = await supabase
      .from('health_checks')
      .update({
        stripe_checkout_session_id: session.id,
        payment_status: 'pending',
      })
      .eq('id', healthCheckId)
      .neq('payment_status', 'paid');

    if (sessionUpdateError) {
      // Webhook finder rapporten via metadata, så betalingen er ikke i fare.
      log.error('Could not store checkout session id:', sessionUpdateError);
    }

    return NextResponse.json({ checkoutUrl: session.url });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    const stripeCode = (error as { type?: string }).type ?? '';
    log.error(`Checkout error: ${message} (type=${stripeCode})`);
    return NextResponse.json({ error: 'Kunne ikke oprette betaling' }, { status: 500 });
  }
}
