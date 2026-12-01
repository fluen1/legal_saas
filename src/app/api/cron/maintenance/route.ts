import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAuthorizedCronRequest, unauthorizedResponse } from '@/lib/auth/cron-auth';
import { sweepStuckHealthChecks } from '@/lib/health-check-sweeper';
import { runRetention } from '@/lib/retention';
import { sendAdminAlert } from '@/lib/email/admin-alert';
import { createLogger } from '@/lib/logger';

const log = createLogger('Maintenance Cron');

export const dynamic = 'force-dynamic';

/**
 * Dagligt vedligehold:
 *  1) marker analyser, der hænger i 'processing' > 10 min, som failed + admin-alarm
 *  2) opbevaring: slet/anonymisér gamle data og ryd rate limit-hændelser
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request.headers)) return unauthorizedResponse();

  const supabase = createAdminClient();
  const result: Record<string, unknown> = {};
  const failures: string[] = [];

  try {
    result.sweeper = await sweepStuckHealthChecks(supabase);
  } catch (err) {
    log.error('Sweeper fejlede:', err);
    failures.push(`sweeper: ${err instanceof Error ? err.message : String(err)}`);
  }

  try {
    const retention = await runRetention(supabase);
    result.retention = retention;
    if (retention.errors.length > 0) failures.push(`retention: ${retention.errors.join(' | ')}`);
  } catch (err) {
    log.error('Retention fejlede:', err);
    failures.push(`retention: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (failures.length > 0) {
    await sendAdminAlert('Maintenance-cron havde fejl', failures.join('\n'));
    return NextResponse.json({ ...result, failures }, { status: 500 });
  }

  return NextResponse.json(result);
}
