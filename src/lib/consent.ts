/**
 * Cookie-samtykke (Consent Mode v2). Kun analytics_storage styres af brugeren.
 * ad_storage, ad_user_data og ad_personalization er altid 'denied'.
 */

export const CONSENT_COOKIE = 'cookie_consent';
export const CONSENT_EVENT = 'retsklar:consent-change';
export const OPEN_BANNER_EVENT = 'retsklar:open-cookie-banner';

export type ConsentValue = 'accepted' | 'rejected';

export function parseConsent(cookieString: string): ConsentValue | null {
  const match = cookieString
    .split(';')
    .map((p) => p.trim())
    .find((row) => row.startsWith(`${CONSENT_COOKIE}=`));
  if (!match) return null;
  const value = match.slice(CONSENT_COOKIE.length + 1);
  return value === 'accepted' || value === 'rejected' ? value : null;
}

/** Det der sendes til gtag('consent','update', ...). Kun analytics_storage ændres. */
export function consentUpdate(value: ConsentValue): { analytics_storage: 'granted' | 'denied' } {
  return { analytics_storage: value === 'accepted' ? 'granted' : 'denied' };
}

export function getCookieConsent(): ConsentValue | null {
  if (typeof document === 'undefined') return null;
  return parseConsent(document.cookie);
}

/** Sletter Googles målingscookies (_ga, _ga_*) når brugeren afviser/trækker samtykke tilbage. */
export function clearAnalyticsCookies(): void {
  if (typeof document === 'undefined') return;
  const names = document.cookie
    .split(';')
    .map((c) => c.split('=')[0].trim())
    .filter((n) => n === '_ga' || n.startsWith('_ga_') || n === '_gid');
  const host = window.location.hostname;
  const domains = [host, `.${host}`, `.${host.replace(/^www\./, '')}`];
  for (const name of names) {
    for (const domain of domains) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=${domain}`;
    }
    document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  }
}

export function setCookieConsent(value: ConsentValue): void {
  const expires = new Date();
  expires.setFullYear(expires.getFullYear() + 1);
  document.cookie = `${CONSENT_COOKIE}=${value}; path=/; expires=${expires.toUTCString()}; SameSite=Lax`;
  window.gtag?.('consent', 'update', consentUpdate(value));
  if (value === 'rejected') clearAnalyticsCookies();
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

/** Åbner cookiebanneret igen (til et "Ændr cookievalg"-link i footeren). */
export function openCookieBanner(): void {
  window.dispatchEvent(new Event(OPEN_BANNER_EVENT));
}
