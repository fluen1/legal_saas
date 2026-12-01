import { Header } from '@/components/shared/Header';
import { Footer } from '@/components/shared/Footer';
import { Hero } from '@/components/landing/Hero';
import { ProblemSection } from '@/components/landing/ProblemSection';
import { HowItWorks } from '@/components/landing/HowItWorks';
import { ReportExample } from '@/components/landing/ReportExample';
import { Pricing } from '@/components/landing/Pricing';
import { Trust } from '@/components/landing/Trust';
import { FAQ } from '@/components/landing/FAQ';
import { FinalCTA } from '@/components/landing/FinalCTA';
import { PRICES, EMAILS, SITE_URL } from '@/config/constants';
import { COMPANY } from '@/config/company';
import { PREMIUM_ENABLED } from '@/config/features';
import { getFaqs } from '@/config/faq';
import type { Metadata } from 'next';

// Forsiden skal have sin EGEN canonical: root-layoutet sætter bevidst ingen
// (en global canonical ville arves af alle undersider og gøre dem til
// dubletter af forsiden).
export const metadata: Metadata = {
  alternates: { canonical: SITE_URL },
};

const jsonLd = [
  {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: COMPANY.name,
    alternateName: COMPANY.brand,
    identifier: COMPANY.cvr,
    url: SITE_URL,
    address: {
      '@type': 'PostalAddress',
      streetAddress: COMPANY.address,
      postalCode: COMPANY.zip,
      addressLocality: COMPANY.city,
      addressCountry: 'DK',
    },
    contactPoint: {
      '@type': 'ContactPoint',
      email: EMAILS.contact,
      contactType: 'customer service',
      availableLanguage: 'Danish',
    },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: COMPANY.brand,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: SITE_URL,
    description: 'AI-drevet juridisk compliance-tjek for danske virksomheder.',
    offers: [
      {
        '@type': 'Offer',
        name: 'Fuld Rapport',
        price: PRICES.full.amount,
        priceCurrency: 'DKK',
        url: `${SITE_URL}/helbredstjek`,
      },
      ...(PREMIUM_ENABLED
        ? [
            {
              '@type': 'Offer',
              name: 'Premium Rapport',
              price: PRICES.premium.amount,
              priceCurrency: 'DKK',
              url: `${SITE_URL}/helbredstjek`,
            },
          ]
        : []),
    ],
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: getFaqs().map((faq) => ({
      '@type': 'Question',
      name: faq.q,
      acceptedAnswer: { '@type': 'Answer', text: faq.a },
    })),
  },
];

export default function LandingPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Header />
      <main id="main-content">
        <Hero />
        <ProblemSection />
        <HowItWorks />
        <ReportExample />
        <Pricing />
        <Trust />
        <FAQ />
        <FinalCTA />
      </main>
      <Footer />
    </>
  );
}

