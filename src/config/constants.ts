// ─── Business constants ───
// Single source of truth for values used across the codebase.

import { COMPANY as COMPANY_ENTITY, COMPANY_FULL_ADDRESS } from './company';

// Virksomhedsdata (navn, CVR, adresse) ligger i ./company.ts. Her afledes kun
// det, som resten af koden allerede bruger (name = brandet "Retsklar").
export const COMPANY = {
  name: COMPANY_ENTITY.brand,
  legalName: COMPANY_ENTITY.name,
  // Ren visningstekst (fx i mail-footers). Brug IKKE denne til at bygge URL'er —
  // apex-værten viderestiller (307) til www, og en canonical/og:url der peger på
  // en viderestillet vært skader indekseringen. Brug SITE_URL nedenfor.
  domain: 'retsklar.dk',
  cvr: COMPANY_ENTITY.cvr,
  address: COMPANY_FULL_ADDRESS,
  founderName: 'Philip',
} as const;

// Den kanoniske oprindelse for alle absolutte URL'er (canonical, og:url, sitemap,
// JSON-LD, links i mails). Sæt ALDRIG denne til en vært der viderestiller.
export const SITE_URL = 'https://www.retsklar.dk' as const;

export const EMAILS = {
  contact: 'kontakt@retsklar.dk',
  noreply: 'noreply@send.retsklar.dk',
  from: `Retsklar <noreply@send.retsklar.dk>`,
  nurtureFrom: `Retsklar <noreply@send.retsklar.dk>`,
  fallbackFrom: 'Retsklar <onboarding@resend.dev>',
} as const;

export const PRICES = {
  full: { amount: 499, label: '499 kr' },
  premium: { amount: 1499, label: '1.499 kr' },
} as const;

export const WIZARD = {
  totalQuestions: 25,
  freeQuestions: 5,
  displayQuestionCount: '25',
  // Realistiske, forbeholdne tidsangivelser — brug disse i al tekst.
  completionMinutes: 5,
  completionTimeText: 'typisk ca. 5-10 minutter',
  analysisTimeText: 'typisk et par minutter',
  consultationMinutes: 30,
} as const;
