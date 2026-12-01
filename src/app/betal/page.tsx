'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Header } from '@/components/shared/Header';
import { Loader2, AlertCircle } from 'lucide-react';
import { PREMIUM_ENABLED } from '@/config/features';
import { startCheckout } from '@/lib/stripe/start-checkout';
import { CheckoutConsentBoxes } from '@/components/report/CheckoutConsentBoxes';

function BetalContent() {
  const searchParams = useSearchParams();
  const healthCheckId = searchParams.get('id');
  const tier: 'full' | 'premium' =
    PREMIUM_ENABLED && searchParams.get('tier') === 'premium' ? 'premium' : 'full';
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [consentB2b, setConsentB2b] = useState(false);
  const [consentWaiver, setConsentWaiver] = useState(false);

  async function handlePay() {
    if (!healthCheckId || !consentB2b || !consentWaiver) return;
    setLoading(true);
    setError(null);
    const result = await startCheckout({ healthCheckId, tier, consentB2b, consentWaiver });
    if (result.ok) {
      window.location.href = result.checkoutUrl;
    } else {
      setError(result.error);
      setLoading(false);
    }
  }

  if (!healthCheckId) {
    return (
      <div className="text-center">
        <AlertCircle className="mx-auto size-10 text-red-500" />
        <p className="mt-4 text-lg font-medium">Manglende rapport-ID</p>
        <Link href="/helbredstjek" className="mt-2 inline-block text-blue-600 underline">
          Gå til helbredstjek
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-sm space-y-4 px-4 text-center">
      <p className="text-lg font-medium">Gå til betaling</p>
      <CheckoutConsentBoxes
        b2b={consentB2b}
        waiver={consentWaiver}
        onB2bChange={(v) => { setConsentB2b(v); setError(null); }}
        onWaiverChange={(v) => { setConsentWaiver(v); setError(null); }}
      />
      {error && (
        <p className="flex items-center justify-center gap-2 text-sm text-red-600">
          <AlertCircle className="size-4" />
          {error}
        </p>
      )}
      <button
        onClick={handlePay}
        disabled={loading || !consentB2b || !consentWaiver}
        className="w-full rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {loading ? <Loader2 className="mx-auto size-5 animate-spin" /> : 'Fortsæt til betaling'}
      </button>
    </div>
  );
}

export default function BetalPage() {
  return (
    <>
      <Header />
      <main className="flex min-h-[60vh] items-center justify-center">
        <Suspense
          fallback={
            <div className="text-center">
              <Loader2 className="mx-auto size-10 animate-spin text-blue-600" />
              <p className="mt-4 text-lg font-medium">Indlæser...</p>
            </div>
          }
        >
          <BetalContent />
        </Suspense>
      </main>
    </>
  );
}
