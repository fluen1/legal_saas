import type { NextRequest } from 'next/server';
import { CONSENT_TEXT_VERSION } from '@/config/consent';

/**
 * Bevis for markedsføringssamtykke (markedsføringsloven §10): tekstversion, IP og user agent.
 * Bemærk: samtykket er ikke dobbelt opt-in (ingen bekræftelsesmail), så beviset dokumenterer
 * hvad der blev indsendt, ikke at indehaveren af e-mailadressen selv har samtykket.
 */
export function marketingConsentEvidence(request: NextRequest) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    null;
  const userAgent = request.headers.get('user-agent')?.slice(0, 300) || null;
  return {
    marketing_consent_text_version: CONSENT_TEXT_VERSION,
    marketing_consent_ip: ip,
    marketing_consent_user_agent: userAgent,
  };
}
