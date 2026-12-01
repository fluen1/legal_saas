import { createLogger } from '@/lib/logger';

const log = createLogger('Retention');

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Opbevaring (se privatlivspolitik pkt. 7 og docs/runbook.md):
 *  - Gratis/ubetalte helbredstjek: slettes 12 måneder efter oprettelse
 *    (mislykkede/ufuldendte allerede efter 30 dage, de har ingen rapport).
 *  - Nurture-, lead magnet- og venteliste-data: slettes efter 12 måneder.
 *  - Betalte rækker: persondata anonymiseres efter 12 måneder; transaktionsdata
 *    (id, betalingsstatus, tier, Stripe-id'er, datoer) bevares 5 år (bogføringsloven,
 *    5 år fra regnskabsårets udgang; vi bruger 6 år fra oprettelse som sikker margin).
 *  - E-mail-præferencer med afmelding bevares (nødvendigt for at overholde afmeldingen).
 *  - Rate limit-hændelser slettes efter 2 døgn.
 */
export const RETENTION = {
  unpaidMonths: 12,
  unpaidFailedDays: 30,
  marketingMonths: 12,
  paidAnonymiseMonths: 12,
  bookkeepingYears: 6,
  usageEventDays: 2,
} as const;

export function monthsAgo(now: Date, months: number): Date {
  const d = new Date(now.getTime());
  d.setUTCMonth(d.getUTCMonth() - months);
  return d;
}

export function daysAgo(now: Date, days: number): Date {
  return new Date(now.getTime() - days * DAY_MS);
}

export function yearsAgo(now: Date, years: number): Date {
  return monthsAgo(now, years * 12);
}

export interface RetentionRow {
  id: string;
  payment_status: string;
  status: string;
  created_at: string;
  anonymised_at: string | null;
  stripe_payment_intent_id: string | null;
  stripe_checkout_session_id?: string | null;
}

export type RetentionAction = 'keep' | 'delete' | 'anonymise';

const UNPAID = new Set(['free']);
const TRANSACTIONAL = new Set(['paid', 'refunded', 'disputed']);

/** Rækker der har eller har haft en betaling skal aldrig slettes før bogføringsfristen. */
export function isTransactional(row: RetentionRow): boolean {
  if (TRANSACTIONAL.has(row.payment_status)) return true;
  if (row.stripe_payment_intent_id) return true;
  return false;
}

/**
 * Afgør hvad der skal ske med en health_checks-række. Ukendte betalingsstatusser
 * (fx 'pending' med åben Stripe-session) behandles forsigtigt: kun slet hvis klart ubetalt.
 */
export function classifyHealthCheck(row: RetentionRow, now: Date): RetentionAction {
  const created = new Date(row.created_at);
  if (Number.isNaN(created.getTime())) return 'keep';

  if (isTransactional(row)) {
    if (created < yearsAgo(now, RETENTION.bookkeepingYears)) return 'delete';
    if (!row.anonymised_at && created < monthsAgo(now, RETENTION.paidAnonymiseMonths)) {
      return 'anonymise';
    }
    return 'keep';
  }

  // Ubetalt: 'free' eller 'pending' uden betalings-id (afbrudt checkout).
  if (!UNPAID.has(row.payment_status) && row.payment_status !== 'pending') return 'keep';

  if (created < monthsAgo(now, RETENTION.unpaidMonths)) return 'delete';
  if (
    (row.status === 'failed' || row.status === 'draft') &&
    created < daysAgo(now, RETENTION.unpaidFailedDays)
  ) {
    return 'delete';
  }
  return 'keep';
}

export function selectByAction(rows: RetentionRow[], now: Date, action: RetentionAction): string[] {
  return rows.filter((r) => classifyHealthCheck(r, now) === action).map((r) => r.id);
}

/** Felter der nulstilles ved anonymisering. Bevarer id, status, betaling, tier, Stripe-id'er, datoer. */
export function anonymisedPatch(id: string, now: Date) {
  return {
    email: `anonymiseret-${id}@anonymiseret.invalid`,
    user_id: null,
    answers: {},
    report: null,
    partial_results: null,
    pipeline_metrics: null,
    analysis_step: null,
    anonymised_at: now.toISOString(),
  };
}

interface DbClient {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

export interface RetentionSummary {
  healthChecksDeleted: number;
  healthChecksAnonymised: number;
  nurtureDeleted: number;
  leadMagnetsDeleted: number;
  waitlistDeleted: number;
  usageEventsDeleted: number;
  errors: string[];
}

const BATCH = 500;

export async function runRetention(db: DbClient, now: Date = new Date()): Promise<RetentionSummary> {
  const summary: RetentionSummary = {
    healthChecksDeleted: 0,
    healthChecksAnonymised: 0,
    nurtureDeleted: 0,
    leadMagnetsDeleted: 0,
    waitlistDeleted: 0,
    usageEventsDeleted: 0,
    errors: [],
  };

  // Kandidater hentes med tre præcise forespørgsler (ingen sultning af en fælles batch).
  // Den rene klassifikation afgør bagefter pr. række, så SQL-filteret aldrig er eneste forsvar.
  const cols =
    'id, payment_status, status, created_at, anonymised_at, stripe_payment_intent_id, stripe_checkout_session_id';
  const unpaidOrOldCutoff = monthsAgo(now, RETENTION.paidAnonymiseMonths).toISOString();
  const failedCutoff = daysAgo(now, RETENTION.unpaidFailedDays).toISOString();
  const bookkeepingCutoff = yearsAgo(now, RETENTION.bookkeepingYears).toISOString();

  const queries = [
    db.from('health_checks').select(cols).lt('created_at', unpaidOrOldCutoff).is('anonymised_at', null).limit(BATCH),
    db.from('health_checks').select(cols).in('status', ['failed', 'draft']).lt('created_at', failedCutoff).limit(BATCH),
    db.from('health_checks').select(cols).lt('created_at', bookkeepingCutoff).limit(BATCH),
  ];
  const results = await Promise.all(queries);
  const byId = new Map<string, RetentionRow>();
  let fetchFailed = false;
  for (const r of results) {
    if (r.error) {
      fetchFailed = true;
      summary.errors.push(`health_checks: ${JSON.stringify(r.error)}`);
      continue;
    }
    for (const row of (r.data ?? []) as RetentionRow[]) byId.set(row.id, row);
  }

  if (!fetchFailed || byId.size > 0) {
    const list = [...byId.values()];

    const toDelete = selectByAction(list, now, 'delete');
    if (toDelete.length > 0) {
      // nurture_emails refererer health_checks(id) uden cascade: slet først.
      const { error: nErr } = await db.from('nurture_emails').delete().in('health_check_id', toDelete);
      if (nErr) summary.errors.push(`nurture_emails (fk): ${JSON.stringify(nErr)}`);
      const { error: dErr } = await db.from('health_checks').delete().in('id', toDelete);
      if (dErr) summary.errors.push(`health_checks delete: ${JSON.stringify(dErr)}`);
      else summary.healthChecksDeleted = toDelete.length;
    }

    for (const id of selectByAction(list, now, 'anonymise')) {
      const { error: aErr } = await db
        .from('health_checks')
        .update(anonymisedPatch(id, now))
        .eq('id', id);
      if (aErr) summary.errors.push(`anonymise ${id}: ${JSON.stringify(aErr)}`);
      else summary.healthChecksAnonymised++;
    }
  }

  const marketingCutoff = monthsAgo(now, RETENTION.marketingMonths).toISOString();

  const deleteOld = async (
    table: string,
    column: string,
    cutoff: string,
    key: 'nurtureDeleted' | 'leadMagnetsDeleted' | 'waitlistDeleted' | 'usageEventsDeleted'
  ) => {
    const { data, error: e } = await db.from(table).delete().lt(column, cutoff).select('id');
    if (e) summary.errors.push(`${table}: ${JSON.stringify(e)}`);
    else summary[key] = Array.isArray(data) ? data.length : 0;
  };

  await deleteOld('nurture_emails', 'created_at', marketingCutoff, 'nurtureDeleted');
  await deleteOld('lead_magnets', 'downloaded_at', marketingCutoff, 'leadMagnetsDeleted');
  await deleteOld('waitlist', 'created_at', marketingCutoff, 'waitlistDeleted');
  await deleteOld(
    'usage_events',
    'created_at',
    daysAgo(now, RETENTION.usageEventDays).toISOString(),
    'usageEventsDeleted'
  );

  log.info('Retention færdig', summary);
  return summary;
}
