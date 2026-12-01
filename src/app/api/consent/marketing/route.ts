import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { rateLimit } from '@/lib/rate-limit';
import { isUuid } from '@/lib/stripe/checkout-urls';
import { marketingConsentEvidence } from '@/lib/consent-evidence';
import { createLogger } from '@/lib/logger';

const log = createLogger('Marketing Consent');

/**
 * Registrerer markedsføringssamtykke (markedsføringsloven §10) for et helbredstjek.
 * Kaldes af wizarden, når brugeren aktivt har afkrydset den separate samtykkeboks.
 * Nurture-cron sender kun til rækker, hvor dette tidsstempel er sat.
 */
export async function POST(request: NextRequest) {
  try {
    const limited = rateLimit(request, { maxRequests: 10, windowMs: 60_000, prefix: 'consent-marketing' });
    if (limited) return limited;

    const { healthCheckId, email } = await request.json();

    if (!isUuid(healthCheckId) || typeof email !== 'string' || !email) {
      return NextResponse.json({ error: 'Ugyldig forespørgsel' }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { data: check, error: fetchError } = await supabase
      .from('health_checks')
      .select('id, email')
      .eq('id', healthCheckId)
      .single();

    if (fetchError || !check || check.email?.toLowerCase() !== email.trim().toLowerCase()) {
      return NextResponse.json({ error: 'Helbredstjek ikke fundet' }, { status: 404 });
    }

    const now = new Date().toISOString();
    const { error } = await supabase
      .from('health_checks')
      .update({ consented_marketing_at: now, ...marketingConsentEvidence(request) })
      .eq('id', healthCheckId)
      .is('consented_marketing_at', null);

    if (error) {
      log.error('Could not store marketing consent:', error);
      return NextResponse.json({ error: 'Kunne ikke gemme samtykke' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    log.error('Error:', error);
    return NextResponse.json({ error: 'Der opstod en fejl' }, { status: 500 });
  }
}
