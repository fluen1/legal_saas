'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { OPEN_BANNER_EVENT, setCookieConsent, type ConsentValue } from '@/lib/consent';
import { useConsent } from '@/lib/use-consent';

/** Bevaret for bagudkompatibilitet: konsolideret i '@/lib/consent'. */
export { getCookieConsent } from '@/lib/consent';

// Begge knapper har identisk størrelse, farve og vægt (ingen "dark pattern").
const BUTTON_CLASS =
  'min-w-[10.5rem] rounded-lg border border-white bg-white px-4 py-2 text-sm font-medium text-[#1e3a5f] transition-colors hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

export function CookieBanner() {
  const consent = useConsent();
  const [reopened, setReopened] = useState(false);

  useEffect(() => {
    const reopen = () => setReopened(true);
    window.addEventListener(OPEN_BANNER_EVENT, reopen);
    return () => window.removeEventListener(OPEN_BANNER_EVENT, reopen);
  }, []);

  function choose(value: ConsentValue) {
    setCookieConsent(value);
    setReopened(false);
  }

  const visible = consent !== 'ssr' && (consent === 'none' || reopened);
  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie-samtykke"
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-surface-border bg-[#1e3a5f] px-6 py-4 shadow-lg"
    >
      <div className="mx-auto flex max-w-[1200px] flex-col items-center gap-4 sm:flex-row sm:justify-between">
        <p className="text-sm leading-relaxed text-white/90">
          Vi bruger Google Analytics til anonym besøgsstatistik, hvis du accepterer. Nødvendige
          cookies sættes altid.{' '}
          <Link
            href="/cookiepolitik"
            className="underline underline-offset-2 transition-colors hover:text-white"
          >
            Læs mere
          </Link>
        </p>
        <div className="flex shrink-0 gap-3">
          <button type="button" onClick={() => choose('rejected')} className={BUTTON_CLASS}>
            Afvis
          </button>
          <button type="button" onClick={() => choose('accepted')} className={BUTTON_CLASS}>
            Acceptér statistik
          </button>
        </div>
      </div>
    </div>
  );
}
