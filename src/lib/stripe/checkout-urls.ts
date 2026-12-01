import { SITE_URL } from '@/config/constants';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/**
 * Bygger success/cancel-URL'er udelukkende server-side ud fra
 * NEXT_PUBLIC_APP_URL (fallback: kanonisk SITE_URL) og rapport-id'et.
 * Klienten får aldrig lov til at levere URL'er.
 */
export function buildCheckoutUrls(healthCheckId: string, appUrl = process.env.NEXT_PUBLIC_APP_URL) {
  const base = (appUrl?.trim() || SITE_URL).replace(/\/+$/, '');
  const id = encodeURIComponent(healthCheckId);
  return {
    successUrl: `${base}/helbredstjek/resultat?id=${id}&paid=true`,
    cancelUrl: `${base}/helbredstjek/resultat?id=${id}`,
  };
}
