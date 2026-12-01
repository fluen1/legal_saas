// FAQ-indhold deles mellem FAQ-komponenten og JSON-LD (FAQPage) på forsiden,
// så tekst, tal og juridiske formuleringer aldrig kommer ud af trit.

import { PRICES, WIZARD } from './constants';
import { COMPANY } from './company';
import { PREMIUM_ENABLED } from './features';

/** Ærlig beskrivelse af, hvem der har gjort hvad. Navn vises kun, hvis COMPANY.jurist er sat. */
export function getWhoIsBehindText(): string {
  const jurist = COMPANY.jurist
    ? `${COMPANY.jurist}, cand.merc.(jur.) fra Aarhus Universitet`
    : 'en jurist med cand.merc.(jur.) fra Aarhus Universitet';
  return (
    `${COMPANY.brand} drives af ${COMPANY.name} (CVR ${COMPANY.cvr}). ` +
    `Det juridiske indhold — lovdatabase, spørgsmål, prompts og kvalitetskontrol — er udarbejdet af ${jurist} ` +
    'med erfaring som in-house Legal Counsel. Selve rapporten genereres af AI (Anthropic Claude) ud fra dine svar og lovdatabasen.'
  );
}

export const DATA_SAFETY_TEXT =
  'Dine data behandles i overensstemmelse med GDPR. Vi bruger udvalgte databehandlere (hosting, database, betaling, e-mail og AI-analyse), som kun behandler data efter vores instruks. Læs mere i vores privatlivspolitik.';

export function getPriceText(): string {
  const base = `Du kan starte helt gratis med en mini-scan (${WIZARD.freeQuestions} spørgsmål). Den fulde rapport (${WIZARD.displayQuestionCount} spørgsmål) koster ${PRICES.full.label} som engangsbetaling.`;
  return PREMIUM_ENABLED
    ? `${base} Premium med personlig opfølgning koster ${PRICES.premium.label}.`
    : base;
}

export function getTimeText(): string {
  return `Det tager ${WIZARD.completionTimeText} at besvare spørgsmålene (den gratis mini-scan med ${WIZARD.freeQuestions} spørgsmål går hurtigere). Herefter analyserer AI dine svar, og analysen tager ${WIZARD.analysisTimeText}.`;
}

export interface FaqItem {
  q: string;
  a: string;
}

export function getFaqs(): FaqItem[] {
  return [
    {
      q: 'Hvad er Retsklar?',
      a: 'Retsklar er et juridisk compliance-tjek — en systematisk gennemgang af din virksomheds juridiske status. Vi analyserer GDPR, ansættelsesret, selskabsforhold og kontrakter for at identificere mangler og risici.',
    },
    {
      q: 'Er det juridisk bindende rådgivning?',
      a: 'Nej. Rapporten er et screening-værktøj, der giver et overblik over potentielle juridiske mangler. Den erstatter ikke individuel rådgivning fra en advokat.',
    },
    { q: 'Hvem står bag?', a: getWhoIsBehindText() },
    { q: 'Hvad koster det?', a: getPriceText() },
    { q: 'Hvor lang tid tager det?', a: getTimeText() },
    { q: 'Er mine data sikre?', a: DATA_SAFETY_TEXT },
    {
      q: 'Kan det erstatte en advokat?',
      a: 'Retsklar er designet til at give dig et overblik, så du ved hvor du står. For komplekse juridiske spørgsmål anbefaler vi altid at søge professionel rådgivning.',
    },
  ];
}
