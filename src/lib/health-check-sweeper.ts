import { createLogger } from '@/lib/logger';
import { sendAdminAlert } from '@/lib/email/admin-alert';

const log = createLogger('Sweeper');

/** En analyse er højst 300 s (maxDuration). Efter 10 min er den død. */
export const STUCK_AFTER_MS = 10 * 60 * 1000;

export interface ProcessingRow {
  id: string;
  email: string;
  payment_status: string;
  status: string;
  updated_at: string;
}

/** Er rækken 'processing' og uændret i længere end tærsklen? */
export function isStuck(row: ProcessingRow, now: Date, thresholdMs: number = STUCK_AFTER_MS): boolean {
  if (row.status !== 'processing') return false;
  const updated = new Date(row.updated_at).getTime();
  if (Number.isNaN(updated)) return false;
  return now.getTime() - updated > thresholdMs;
}

export function selectStuckRows(
  rows: ProcessingRow[],
  now: Date = new Date(),
  thresholdMs: number = STUCK_AFTER_MS
): ProcessingRow[] {
  return rows.filter((r) => isStuck(r, now, thresholdMs));
}

/** Betalt eller i betaling: her skal ejeren handle (refundér manuelt). */
export function isPayingRow(row: Pick<ProcessingRow, 'payment_status'>): boolean {
  return row.payment_status === 'paid' || row.payment_status === 'pending';
}

interface SweeperClient {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

export interface SweepResult {
  swept: number;
  ids: string[];
  paying: string[];
}

export async function sweepStuckHealthChecks(
  supabase: SweeperClient,
  now: Date = new Date(),
  thresholdMs: number = STUCK_AFTER_MS
): Promise<SweepResult> {
  const cutoff = new Date(now.getTime() - thresholdMs).toISOString();
  const { data, error } = await supabase
    .from('health_checks')
    .select('id, email, payment_status, status, updated_at')
    .eq('status', 'processing')
    .lt('updated_at', cutoff)
    .limit(200);

  if (error) {
    log.error('Kunne ikke hente hængende analyser:', error);
    throw new Error('Sweeper: forespørgsel fejlede');
  }

  const stuck = selectStuckRows((data ?? []) as ProcessingRow[], now, thresholdMs);
  const swept: ProcessingRow[] = [];

  for (const row of stuck) {
    // .eq('status','processing') sikrer at vi ikke overskriver en analyse, der netop blev færdig.
    const { data: updated, error: updErr } = await supabase
      .from('health_checks')
      .update({
        status: 'failed',
        analysis_status: 'error',
        analysis_step: 'Analysen blev afbrudt og kunne ikke gennemføres',
      })
      .eq('id', row.id)
      .eq('status', 'processing')
      .select('id');
    if (updErr) {
      log.error(`Kunne ikke markere ${row.id} som failed:`, updErr);
      continue;
    }
    if (Array.isArray(updated) && updated.length > 0) swept.push(row);
  }

  const paying = swept.filter(isPayingRow).map((r) => r.id);

  if (swept.length > 0) {
    const lines = swept.map(
      (r) => `${r.id}  ${r.email}  betaling=${r.payment_status}  sidst opdateret=${r.updated_at}`
    );
    await sendAdminAlert(
      paying.length > 0
        ? `BETALENDE KUNDE: ${paying.length} analyse(r) hang fast`
        : `${swept.length} analyse(r) hang fast og er markeret som fejlet`,
      `Rækker i 'processing' i mere end ${Math.round(thresholdMs / 60000)} minutter er markeret failed.\n\n${lines.join('\n')}\n\n` +
        (paying.length > 0
          ? `Betalende (refundér manuelt i Stripe, se docs/runbook.md): ${paying.join(', ')}`
          : 'Ingen af dem var betalt.')
    );
  }

  return { swept: swept.length, ids: swept.map((r) => r.id), paying };
}

/**
 * Doven sweep ved statuspolling: ses en række i 'processing' uden opdatering i mere end
 * tærsklen, markeres den failed og admin får alarmen med det samme, i stedet for at vente
 * på det daglige cron. Returnerer true, hvis dette kald markerede rækken.
 */
export async function sweepIfStuck(
  supabase: SweeperClient,
  row: ProcessingRow,
  now: Date = new Date(),
  thresholdMs: number = STUCK_AFTER_MS
): Promise<boolean> {
  if (!isStuck(row, now, thresholdMs)) return false;

  const { data: updated, error } = await supabase
    .from('health_checks')
    .update({
      status: 'failed',
      analysis_status: 'error',
      analysis_step: 'Analysen blev afbrudt og kunne ikke gennemføres',
    })
    .eq('id', row.id)
    .eq('status', 'processing')
    .select('id');
  if (error) {
    log.error(`Kunne ikke markere ${row.id} som failed:`, error);
    return false;
  }
  // Kun den, der faktisk skiftede rækken, sender alarmen (ingen dobbeltmails ved parallel polling).
  if (!Array.isArray(updated) || updated.length === 0) return false;

  const paying = isPayingRow(row);
  await sendAdminAlert(
    paying
      ? `BETALENDE KUNDE: analyse hang fast (${row.id})`
      : `Analyse hang fast og er markeret som fejlet (${row.id})`,
    `Rækken var i 'processing' i mere end ${Math.round(thresholdMs / 60000)} minutter (fundet ved statuspolling).\n\n` +
      `${row.id}  ${row.email}  betaling=${row.payment_status}  sidst opdateret=${row.updated_at}\n\n` +
      (paying
        ? 'Kunden har betalt eller er i betaling: refundér manuelt i Stripe (docs/runbook.md).'
        : 'Ikke betalt.')
  ).catch(() => {});
  return true;
}
