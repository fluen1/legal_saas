import { createHmac } from 'node:crypto';
import { createLogger } from '@/lib/logger';

const log = createLogger('Rate limit');

/**
 * Vedvarende rate limit og dagligt loft for det gratis helbredstjek.
 * Selve tællingen sker atomisk i Postgres (migration 014, claim_free_check_slot),
 * så den holder på tværs af serverless-instanser.
 */

export const FREE_CHECK_LIMITS = {
  /** Max gratis tjek pr. IP pr. time */
  ipMax: 6,
  ipWindowSeconds: 60 * 60,
  /** Max gratis tjek pr. e-mail pr. døgn */
  emailMax: 3,
  emailWindowSeconds: 24 * 60 * 60,
} as const;

export const DEFAULT_DAILY_CAP = 200;

/** Læser FREE_CHECKS_DAILY_CAP; ugyldige værdier giver standarden (200). */
export function getDailyCap(raw: string | undefined = process.env.FREE_CHECKS_DAILY_CAP): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_DAILY_CAP;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) return DEFAULT_DAILY_CAP;
  return n;
}

/**
 * HMAC-SHA256 med hemmelig nøgle (RATE_LIMIT_SALT), så rå IP og e-mail aldrig gemmes i
 * rate limit-tabellen, og hashene ikke kan gættes baglæns uden nøglen.
 */
export function hashIdentifier(value: string, salt: string = process.env.RATE_LIMIT_SALT ?? ''): string {
  return createHmac('sha256', salt).update(value.trim().toLowerCase()).digest('hex');
}

/** Er saltet påkrævet og mangler? I produktion lukker vi hellere end at gemme gættelige hashes. */
export function isSaltMissing(
  salt: string | undefined,
  nodeEnv: string | undefined = process.env.NODE_ENV
): boolean {
  return nodeEnv === 'production' && (salt === undefined || salt.trim().length < 16);
}

export function getClientIp(headers: Pick<Headers, 'get'>): string {
  return (
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headers.get('x-real-ip')?.trim() ||
    'unknown'
  );
}

export type SlotRejectReason = 'ip_limit' | 'email_limit' | 'daily_cap' | 'unavailable';

export type SlotResult =
  | { allowed: true }
  | { allowed: false; reason: SlotRejectReason; retryAfterSeconds: number; firstHit: boolean };

interface RpcClient {
  rpc: (
    fn: string,
    args: Record<string, unknown>
  ) => PromiseLike<{ data: unknown; error: unknown }>;
}

/**
 * Reserverer en plads til en pipeline-kørsel. Lukker for fejl (fail closed):
 * kan databasen ikke svare, afvises kørslen, så AI-omkostningen aldrig er ubegrænset.
 */
export async function claimFreeCheckSlot(
  client: RpcClient,
  input: { ip: string; email: string },
  options: { dailyCap?: number; salt?: string; nodeEnv?: string } = {}
): Promise<SlotResult> {
  const dailyCap = options.dailyCap ?? getDailyCap();
  const salt = options.salt ?? process.env.RATE_LIMIT_SALT ?? '';

  // Uden en rigtig hemmelig nøgle i produktion ville IP/e-mail-hashes kunne vendes tilbage.
  if (isSaltMissing(salt, options.nodeEnv)) {
    log.error('RATE_LIMIT_SALT mangler eller er under 16 tegn i produktion. Afviser (fail closed).');
    return { allowed: false, reason: 'unavailable', retryAfterSeconds: 60, firstHit: false };
  }

  let data: unknown;
  let error: unknown;
  try {
    ({ data, error } = await client.rpc('claim_free_check_slot', {
      p_ip_hash: hashIdentifier(input.ip, salt),
      p_email_hash: hashIdentifier(input.email, salt),
      p_ip_max: FREE_CHECK_LIMITS.ipMax,
      p_ip_window_seconds: FREE_CHECK_LIMITS.ipWindowSeconds,
      p_email_max: FREE_CHECK_LIMITS.emailMax,
      p_email_window_seconds: FREE_CHECK_LIMITS.emailWindowSeconds,
      p_daily_cap: dailyCap,
    }));
  } catch {
    return { allowed: false, reason: 'unavailable', retryAfterSeconds: 60, firstHit: false };
  }

  const row = data as
    | { allowed?: boolean; reason?: string | null; retry_after_seconds?: number; first_hit?: boolean }
    | null;

  if (error || !row || typeof row.allowed !== 'boolean') {
    return { allowed: false, reason: 'unavailable', retryAfterSeconds: 60, firstHit: false };
  }
  if (row.allowed) return { allowed: true };

  const reason: SlotRejectReason =
    row.reason === 'ip_limit' || row.reason === 'email_limit' || row.reason === 'daily_cap'
      ? row.reason
      : 'unavailable';

  return {
    allowed: false,
    reason,
    retryAfterSeconds: Math.max(1, Math.round(row.retry_after_seconds ?? 60)),
    firstHit: row.first_hit === true,
  };
}

export function slotRejectionMessage(reason: SlotRejectReason): string {
  switch (reason) {
    case 'ip_limit':
      return 'Der er sendt for mange helbredstjek fra din forbindelse på kort tid. Prøv igen senere.';
    case 'email_limit':
      return 'Du har nået grænsen på 3 helbredstjek per 24 timer. Prøv igen senere.';
    case 'daily_cap':
      return 'Vi har nået dagens grænse for gratis helbredstjek og har midlertidigt lukket for nye. Dine svar er ikke gemt. Prøv igen i morgen.';
    default:
      return 'Tjenesten er midlertidigt utilgængelig. Prøv igen om lidt.';
  }
}

export function slotRejectionStatus(reason: SlotRejectReason): number {
  return reason === 'ip_limit' || reason === 'email_limit' ? 429 : 503;
}
