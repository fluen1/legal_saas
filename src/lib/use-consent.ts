'use client';

import { useSyncExternalStore } from 'react';
import { CONSENT_EVENT, getCookieConsent } from '@/lib/consent';

function subscribe(onChange: () => void) {
  window.addEventListener(CONSENT_EVENT, onChange);
  return () => window.removeEventListener(CONSENT_EVENT, onChange);
}

/** 'none' = intet valg endnu, 'ssr' = under server-rendering/hydrering. */
export function useConsent(): 'accepted' | 'rejected' | 'none' | 'ssr' {
  return useSyncExternalStore(
    subscribe,
    () => getCookieConsent() ?? 'none',
    () => 'ssr'
  );
}
