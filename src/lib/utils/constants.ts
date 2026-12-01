export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Retsklar';
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

export const SCORE_COLORS = {
  red: '#EF4444',
  yellow: '#F59E0B',
  green: '#22C55E',
} as const;

export const SCORE_LABELS = {
  red: 'Kritisk',
  yellow: 'Bør forbedres',
  green: 'God stand',
} as const;

export const SCORE_BG_CLASSES = {
  red: 'bg-red-100 text-red-800 border-red-200',
  yellow: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  green: 'bg-green-100 text-green-800 border-green-200',
} as const;

export const RISK_LABELS = {
  critical: 'Kritisk',
  important: 'Vigtig',
  recommended: 'Anbefalet',
} as const;

export const RISK_COLORS = {
  critical: 'bg-red-100 text-red-700',
  important: 'bg-yellow-100 text-yellow-700',
  recommended: 'bg-blue-100 text-blue-700',
} as const;

import lawMetadata from '@/data/laws/metadata.json';

/** "24. februar 2026" ud fra et ISO-tidsstempel (UTC). */
export function formatDanishDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const months = [
    'januar', 'februar', 'marts', 'april', 'maj', 'juni',
    'juli', 'august', 'september', 'oktober', 'november', 'december',
  ];
  return `${d.getUTCDate()}. ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Lovdatabasens dato (metadata.json lastUpdated), fx "24. februar 2026". */
export const LAW_DATABASE_DATE = formatDanishDate(lawMetadata.lastUpdated);

/** AI-gennemsigtighed (AI Act art. 50) — vises ved wizard-start og i rapportens header. */
export const AI_TRANSPARENCY_TEXT = `Rapporten er genereret af AI (Anthropic Claude) på baggrund af dine svar og en lovdatabase pr. ${LAW_DATABASE_DATE}.`;

export const DISCLAIMER_TEXT = `Denne rapport er en AI-genereret screening baseret på dine svar og en lovdatabase pr. ${LAW_DATABASE_DATE}. Den er ikke juridisk rådgivning og erstatter ikke rådgivning fra en advokat eller anden juridisk rådgiver. Vi kan ikke garantere, at rapporten er fuldstændig eller fejlfri, og du bør søge individuel rådgivning, før du træffer væsentlige beslutninger.`;

export const LOCAL_STORAGE_KEY = 'wizard-answers';
