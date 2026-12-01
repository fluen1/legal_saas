import { NextRequest, NextResponse } from 'next/server';
import { getStripe } from '@/lib/stripe/client';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendPurchaseEmail } from '@/lib/email/resend';
import { sendAdminAlert } from '@/lib/email/admin-alert';
import { TIER_PRICES } from '@/lib/stripe/config';
import Stripe from 'stripe';
import { createLogger, requireEnv } from '@/lib/logger';

const log = createLogger('Stripe Webhook');

type Supabase = ReturnType<typeof createAdminClient>;

/** Fejl der skal give HTTP 500, så Stripe forsøger igen. */
class RetryableError extends Error {}

function paymentIntentId(pi: string | { id: string } | null | undefined): string | null {
  if (!pi) return null;
  return typeof pi === 'string' ? pi : pi.id;
}

async function handleCheckoutCompleted(supabase: Supabase, session: Stripe.Checkout.Session) {
  const { healthCheckId, tier } = session.metadata || {};

  if (!healthCheckId) {
    // Ikke et event vi kan koble til en rapport; retry hjælper ikke.
    log.error('Missing healthCheckId in session metadata');
    return;
  }

  if (session.payment_status !== 'paid') {
    log.warn(`Session ${session.id} completed but payment_status=${session.payment_status}; ignoring`);
    return;
  }

  const purchaseTier = (tier === 'premium' ? 'premium' : 'full') as 'full' | 'premium';

  // Betinget opdatering: kun free/pending -> paid. Aldrig nedgradér, aldrig overskriv refunded/disputed.
  const { data: updated, error: updateError } = await supabase
    .from('health_checks')
    .update({
      payment_status: 'paid',
      tier: purchaseTier,
      stripe_payment_intent_id: paymentIntentId(session.payment_intent as string | null),
    })
    .eq('id', healthCheckId)
    .in('payment_status', ['free', 'pending'])
    .select('id, email');

  if (updateError) {
    log.error('Supabase update error:', updateError);
    sendAdminAlert(
      'Stripe webhook Supabase update fejl',
      `Health check: ${healthCheckId}\nTier: ${tier}\nError: ${JSON.stringify(updateError)}`
    ).catch(() => {});
    throw new RetryableError('health_checks update failed');
  }

  const transitioned = updated?.[0];
  if (!transitioned) {
    log.info(`health_check ${healthCheckId} already paid/refunded/disputed or missing; no transition`);
    return;
  }

  log.info(`Updated health_check ${healthCheckId} to paid`);

  const email = transitioned.email as string | null;
  if (!email) return;

  const amount = session.amount_total
    ? Math.round(session.amount_total / 100)
    : TIER_PRICES[purchaseTier] || 499;

  try {
    await sendPurchaseEmail({ to: email, reportId: healthCheckId, tier: purchaseTier, amount });
  } catch (err) {
    // Betalingen er registreret; en fejlet kvitteringsmail må ikke udløse retry (ville ikke gensende alligevel).
    log.error('Email send error:', err);
    sendAdminAlert(
      'Kvitteringsmail fejlede',
      `Health check: ${healthCheckId}\nFejl: ${err instanceof Error ? err.message : String(err)}`
    ).catch(() => {});
  }

  // Stop nurture-sekvensen straks efter betaling
  const { error: nurtureErr } = await supabase
    .from('nurture_emails')
    .update({ completed: true })
    .eq('email', email)
    .eq('completed', false);
  if (nurtureErr) log.error('Nurture stop on payment failed:', nurtureErr);
}

async function handleRefunded(supabase: Supabase, charge: Stripe.Charge) {
  const pi = paymentIntentId(charge.payment_intent);
  log.info(`charge.refunded — paymentIntent=${pi}, fullyRefunded=${charge.refunded}`);
  if (!pi) return;

  if (!charge.refunded) {
    // Delvis refundering: rapporten er stadig leveret; adviser kun.
    sendAdminAlert(
      'Stripe delvis refundering',
      `Payment Intent: ${pi}\nRefunderet: ${(charge.amount_refunded / 100).toFixed(2)} ${charge.currency.toUpperCase()}`
    ).catch(() => {});
    return;
  }

  const { data: updated, error } = await supabase
    .from('health_checks')
    .update({ payment_status: 'refunded' })
    .eq('stripe_payment_intent_id', pi)
    .eq('payment_status', 'paid')
    .select('id, email');

  if (error) {
    log.error('Refund update failed:', error);
    throw new RetryableError('refund update failed');
  }

  const check = updated?.[0];
  if (check) {
    log.info(`Refunded health_check ${check.id}`);
    sendAdminAlert(
      'Stripe refund behandlet',
      `Health check: ${check.id}\nEmail: ${check.email}\nPayment Intent: ${pi}`
    ).catch(() => {});
  }
}

async function handleDispute(supabase: Supabase, dispute: Stripe.Dispute) {
  const pi = paymentIntentId(dispute.payment_intent);
  log.warn(`charge.dispute.created — paymentIntent=${pi}, reason=${dispute.reason}`);
  if (!pi) return;

  const { data: updated, error } = await supabase
    .from('health_checks')
    .update({ payment_status: 'disputed' })
    .eq('stripe_payment_intent_id', pi)
    .in('payment_status', ['paid', 'refunded'])
    .select('id, email');

  if (error) {
    log.error('Dispute update failed:', error);
    throw new RetryableError('dispute update failed');
  }

  const check = updated?.[0];
  sendAdminAlert(
    'STRIPE DISPUTE — kræver handling',
    `Health check: ${check?.id ?? 'ukendt'}\nEmail: ${check?.email ?? 'ukendt'}\nPayment Intent: ${pi}\nÅrsag: ${dispute.reason}\nBeløb: ${(dispute.amount / 100).toFixed(2)} ${dispute.currency.toUpperCase()}\n\nLog ind på Stripe Dashboard for at besvare disputen.`
  ).catch(() => {});
}

export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get('stripe-signature');

  if (!signature) {
    log.error('Missing stripe-signature header');
    return NextResponse.json({ error: 'Missing signature' }, { status: 400 });
  }

  let event: Stripe.Event;

  try {
    event = getStripe().webhooks.constructEvent(
      body,
      signature,
      requireEnv('STRIPE_WEBHOOK_SECRET')
    );
  } catch (err) {
    log.error('Signature verification failed:', err);
    sendAdminAlert(
      'Stripe webhook signature fejl',
      `Signature verification failed.\nError: ${err instanceof Error ? err.message : String(err)}`
    ).catch(() => {});
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  log.info(`Received event: ${event.type} (${event.id})`);

  const supabase = createAdminClient();

  // Idempotens: reservér event.id. Unik-konflikt = allerede behandlet -> 200.
  const { error: claimError } = await supabase
    .from('stripe_events')
    .insert({ id: event.id, type: event.type });

  if (claimError) {
    if ((claimError as { code?: string }).code === '23505') {
      log.info(`Duplicate event ${event.id}; ignoring`);
      return NextResponse.json({ received: true, duplicate: true });
    }
    log.error('stripe_events insert failed:', claimError);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  }

  try {
    if (event.type === 'checkout.session.completed') {
      await handleCheckoutCompleted(supabase, event.data.object as Stripe.Checkout.Session);
    } else if (event.type === 'charge.refunded') {
      await handleRefunded(supabase, event.data.object as Stripe.Charge);
    } else if (event.type === 'charge.dispute.created') {
      await handleDispute(supabase, event.data.object as Stripe.Dispute);
    } else {
      log.info(`Unhandled event type: ${event.type}`);
    }
  } catch (err) {
    // Frigiv reservationen, så Stripes genforsøg bliver behandlet.
    await supabase.from('stripe_events').delete().eq('id', event.id);
    if (err instanceof RetryableError) {
      return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
    }
    log.error('Unexpected webhook error:', err);
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
