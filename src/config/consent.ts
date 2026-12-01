// Samtykketekster og version for samtykker. Teksten gemmes ikke pr. række;
// versionen gør det muligt at se, hvilken ordlyd kunden har set.
// Ændres en tekst, skal CONSENT_TEXT_VERSION opdateres.
export const CONSENT_TEXT_VERSION = '2026-12-01';

export const CONSENT_TEXTS = {
  b2b: 'Jeg køber på vegne af en virksomhed.',
  waiver:
    'Jeg anmoder om, at leveringen af det digitale indhold påbegyndes straks, og jeg anerkender, at jeg mister min fortrydelsesret, når rapporten er leveret fuldt ud. Jeg har læst handelsbetingelserne.',
  marketing:
    'Ja tak, send mig praktiske juridiske tips på e-mail. Du kan altid afmelde.',
} as const;
