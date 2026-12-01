/**
 * Regler for hvornår en klient-leveret healthCheckId må genbruges.
 * Uden disse kunne en kendt id bruges til at overskrive en andens (eller en betalt)
 * række og starte en ny pipeline-kørsel på den.
 */

export const SESSION_COOKIE = 'rk_hc';
export const SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60;

export interface ExistingCheck {
  id: string;
  email: string;
  user_id: string | null;
  status: string;
  payment_status: string;
}

export interface RerunContext {
  email: string;
  userId: string | null;
  /** Id'et fra browserens httpOnly-cookie (sættes når serveren selv opretter en række) */
  sessionCheckId: string | null;
}

/** Hører rækken til samme e-mail og samme bruger/session som forespørgslen? */
export function belongsToRequester(row: ExistingCheck, ctx: RerunContext): boolean {
  if (row.email.trim().toLowerCase() !== ctx.email.trim().toLowerCase()) return false;
  if (row.user_id) return row.user_id === ctx.userId;
  // Anonym række: kræv at denne browser selv har oprettet den.
  return ctx.sessionCheckId !== null && ctx.sessionCheckId === row.id;
}

/**
 * Må en eksisterende række køres igen med nye svar?
 * Kun hvis den tilhører den, der spørger, er gratis (hverken betalt, afventer
 * betaling, refunderet eller bestridt) og ikke allerede er under analyse.
 */
export function canRerun(row: ExistingCheck | null | undefined, ctx: RerunContext): boolean {
  if (!row) return false;
  if (!belongsToRequester(row, ctx)) return false;
  if (row.payment_status !== 'free') return false;
  if (row.status === 'processing') return false;
  return true;
}

/** Må en igangværende analyse returneres igen (idempotens ved dobbelt-indsendelse)? */
export function canReturnProcessing(row: ExistingCheck | null | undefined, ctx: RerunContext): boolean {
  if (!row) return false;
  return row.status === 'processing' && belongsToRequester(row, ctx);
}
