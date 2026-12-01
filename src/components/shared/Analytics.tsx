'use client';

import Script from 'next/script';
import { Analytics as VercelAnalytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { consentUpdate } from '@/lib/consent';
import { useConsent } from '@/lib/use-consent';

const GA_ID = 'G-14NV7YJ0TR';

export function Analytics() {
  const consented = useConsent() === 'accepted';

  return (
    <>
      {/* Google Analytics indlæses først efter aktivt samtykke (Consent Mode v2:
          standard 'denied' i EØS sættes i layout.tsx). Ingen forespørgsler til Google før accept. */}
      {consented && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
            strategy="afterInteractive"
          />
          <Script id="gtag-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              if (typeof window.gtag !== 'function') { window.gtag = function(){dataLayer.push(arguments);}; }
              gtag('consent', 'update', ${JSON.stringify(consentUpdate('accepted'))});
              gtag('js', new Date());
              gtag('config', '${GA_ID}');
            `}
          </Script>
        </>
      )}
      {/* Cookieløs, anonym måling (ingen personhenførbare identifikatorer). */}
      <VercelAnalytics />
      <SpeedInsights />
    </>
  );
}
