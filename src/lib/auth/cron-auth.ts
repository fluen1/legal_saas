import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';

/**
 * Sammenligning i konstant tid. Begge sider hashes først, så længden ikke lækker
 * og timingSafeEqual altid får buffere af samme størrelse.
 */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Autorisation til cron- og admin-ruter. Kun header-baseret (aldrig ?secret=
 * i URL'en, som havner i logs):
 *  - `Authorization: Bearer <CRON_SECRET>` (det Vercel Cron sender)
 *  - `Authorization: Bearer <ADMIN_SECRET>` eller `x-admin-secret: <ADMIN_SECRET>` (manuel kørsel)
 * Er en hemmelighed ikke sat, kan den aldrig matche.
 */
export function isAuthorizedCronRequest(
  headers: Pick<Headers, 'get'>,
  env: Record<string, string | undefined> = process.env
): boolean {
  const cronSecret = env.CRON_SECRET;
  const adminSecret = env.ADMIN_SECRET;

  const authHeader = headers.get('authorization');
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const adminHeader = headers.get('x-admin-secret');

  let ok = false;
  if (cronSecret && bearer !== null && safeEqual(bearer, cronSecret)) ok = true;
  if (adminSecret && bearer !== null && safeEqual(bearer, adminSecret)) ok = true;
  if (adminSecret && adminHeader !== null && safeEqual(adminHeader, adminSecret)) ok = true;
  return ok;
}

export function unauthorizedResponse() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}
