// Samtykketekster og version for samtykker. Teksten gemmes ikke pr. række;
// versionen gør det muligt at se, hvilken ordlyd kunden har set.
// Ændres en tekst, skal CONSENT_TEXT_VERSION opdateres.
export const CONSENT_TEXT_VERSION = '2026-12-01';

/** Fortrydelsesret-teksten er delt i to dele omkring linket til handelsbetingelserne, så ét kildested bruges både til visning og version. */
export const WAIVER_TEXT_PARTS = {
  beforeLink:
    'Jeg anmoder om, at leveringen af det digitale indhold påbegyndes straks, og jeg anerkender, at jeg mister min fortrydelsesret, når rapporten er leveret fuldt ud. Jeg har læst ',
  linkText: 'handelsbetingelserne',
  afterLink: '.',
} as const;

export const CONSENT_TEXTS = {
  b2b: 'Jeg køber på vegne af en virksomhed.',
  waiver: `${WAIVER_TEXT_PARTS.beforeLink}${WAIVER_TEXT_PARTS.linkText}${WAIVER_TEXT_PARTS.afterLink}`,
  marketing:
    'Ja tak, send mig praktiske juridiske tips på e-mail. Du kan altid afmelde.',
} as const;
