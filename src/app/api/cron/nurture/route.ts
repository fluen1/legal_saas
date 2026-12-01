import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  sendNurtureEmail,
  getNextSendDate,
} from '@/lib/email/resend';
import { createLogger } from '@/lib/logger';

const log = createLogger('Nurture Cron');
const BATCH_SIZE = 50;
const STUCK_MINUTES = 15;

interface NurtureRow {
  id: string;
  health_check_id: string | null;
  email: string;
  name: string | null;
  sequence_step: number;
  score_level: string | null;
  issue_count: number | null;
  consented_marketing_at: string | null;
}

interface HealthCheckRow {
  id: string;
  email: string;
  report: unknown;
  overall_score: string | null;
  payment_status: string;
  consented_marketing_at: string | null;
}

export async function GET(request: NextRequest) {
  // Verify cron secret — always required in production
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createAdminClient();

  // 1. Atomisk claim via RPC: kun forfaldne rækker MED markedsføringssamtykke,
  //    og rækker der har hængt i processing frigives først (stuck-unlock).
  const { data: claimed, error: claimError } = await supabase.rpc('claim_nurture_batch', {
    batch_size: BATCH_SIZE,
    stuck_minutes: STUCK_MINUTES,
  });

  if (claimError) {
    log.error('Claim error:', claimError);
    return NextResponse.json({ error: 'Claim failed' }, { status: 500 });
  }

  const claimedRows = (claimed ?? []) as NurtureRow[];
  if (claimedRows.length === 0) {
    return NextResponse.json({ processed: 0, message: 'No due emails' });
  }

  // 2. Hent tilknyttede helbredstjek separat (RPC returnerer kun nurture-rækker)
  const hcIds = claimedRows.map((r) => r.health_check_id).filter((id): id is string => !!id);
  const hcById = new Map<string, HealthCheckRow>();
  if (hcIds.length > 0) {
    const { data: hcs, error: hcError } = await supabase
      .from('health_checks')
      .select('id, email, report, overall_score, payment_status, consented_marketing_at')
      .in('id', hcIds);
    if (hcError) {
      log.error('Health check fetch error:', hcError);
      await supabase
        .from('nurture_emails')
        .update({ processing: false, processing_started_at: null })
        .in('id', claimedRows.map((r) => r.id));
      return NextResponse.json({ error: 'Database error' }, { status: 500 });
    }
    for (const hc of (hcs ?? []) as HealthCheckRow[]) hcById.set(hc.id, hc);
  }

  const dueEmails = claimedRows.map((r) => ({
    ...r,
    health_checks: r.health_check_id ? hcById.get(r.health_check_id) ?? null : null,
  }));

  let sent = 0;
  let skipped = 0;
  let errors = 0;

  for (const record of dueEmails) {
    try {
      const hc = record.health_checks;

      // Forsvar i dybden: aldrig send uden markedsføringssamtykke (markedsføringsloven §10)
      if (!record.consented_marketing_at && !hc?.consented_marketing_at) {
        await supabase
          .from('nurture_emails')
          .update({ completed: true, processing: false, processing_started_at: null })
          .eq('id', record.id);
        skipped++;
        continue;
      }

      // If user has paid, stop the nurture sequence
      if (hc?.payment_status === 'paid') {
        await supabase
          .from('nurture_emails')
          .update({ completed: true, processing: false, processing_started_at: null })
          .eq('id', record.id);
        skipped++;
        continue;
      }

      // Check if unsubscribed via email_preferences table
      const { data: prefs } = await supabase
        .from('email_preferences')
        .select('unsubscribed')
        .eq('email', record.email)
        .single();

      if (prefs?.unsubscribed) {
        await supabase
          .from('nurture_emails')
          .update({ unsubscribed: true, completed: true, processing: false, processing_started_at: null })
          .eq('id', record.id);
        skipped++;
        continue;
      }

      // sequence_step is 0-based in DB: 0 = welcome sent, nurture emails are 1-5
      const nextStep = record.sequence_step + 1;

      // If sequence is complete
      if (nextStep > 5) {
        await supabase
          .from('nurture_emails')
          .update({ completed: true, processing: false, processing_started_at: null })
          .eq('id', record.id);
        skipped++;
        continue;
      }

      // Count issues from report (0 for lead-magnet nurture)
      const report = hc?.report as { areas?: { issues?: unknown[] }[] } | null;
      const issueCount = record.issue_count
        ?? report?.areas?.reduce(
          (sum: number, a: { issues?: unknown[] }) => sum + (a.issues?.length ?? 0),
          0
        ) ?? 0;

      // Determine score level: prefer stored, fallback to health check, default yellow
      const scoreLevel = (record.score_level || hc?.overall_score || 'yellow') as 'red' | 'yellow' | 'green';

      // Send via consolidated resend.ts
      await sendNurtureEmail({
        to: record.email,
        name: record.name ?? undefined,
        reportId: hc?.id ?? record.health_check_id ?? '',
        scoreLevel,
        issueCount,
        step: nextStep as 1 | 2 | 3 | 4 | 5,
      });

      // Update record — release processing lock
      const isLastStep = nextStep >= 5;
      await supabase
        .from('nurture_emails')
        .update({
          sequence_step: nextStep,
          last_sent_at: new Date().toISOString(),
          next_send_at: isLastStep ? null : getNextSendDate(nextStep).toISOString(),
          completed: isLastStep,
          processing: false,
          processing_started_at: null,
        })
        .eq('id', record.id);

      sent++;
    } catch (err) {
      log.error(`Error processing ${record.id}:`, err);
      // Release processing lock on error so it can be retried next cron run
      await supabase
        .from('nurture_emails')
        .update({ processing: false, processing_started_at: null })
        .eq('id', record.id);
      errors++;
    }
  }

  log.info(`Done: sent=${sent}, skipped=${skipped}, errors=${errors}`);
  return NextResponse.json({ processed: dueEmails.length, sent, skipped, errors });
}
