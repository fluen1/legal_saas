/**
 * Deterministisk beregning af arbejdsgiverens opsigelsesvarsel efter funktionærloven.
 * Ingen AI. Alle paragrafhenvisninger er kontrolleret mod lovteksten i
 * src/data/laws/employment/funktionaerloven.md (LBK nr. 1002 af 24/08/2017).
 *
 * Datoer håndteres som rene kalenderdatoer (ÅÅÅÅ-MM-DD) uden klokkeslæt og
 * tidszone, så der ikke opstår sommertid- eller UTC-fejl (Europe/Copenhagen).
 */

export type Funktionaer = 'ja' | 'nej' | 'ved-ikke';

export interface OpsigelsesvarselInput {
  /** ÅÅÅÅ-MM-DD */
  ansaettelsesdato: string;
  /** ÅÅÅÅ-MM-DD */
  opsigelsesdato: string;
  funktionaer: Funktionaer;
  /** Er der aftalt prøvetid (ansættelse på prøve)? */
  proevetidAftalt?: boolean;
  /** Indeholder kontrakten en skriftlig 120-dages-regel? */
  hundredeOgTyveDageAftalt?: boolean;
  /** Funktionærens alder ved opsigelsen */
  alder?: number;
  saerligBeskyttelse?: {
    graviditetBarsel?: boolean;
    tillidsrepraesentant?: boolean;
    sygdom?: boolean;
  };
}

export interface Kilde {
  paragraf: string;
  tekst: string;
}

export interface Advarsel {
  /** 'info' = oplysning, 'vurdering' = kræver konkret vurdering */
  niveau: 'info' | 'vurdering';
  tekst: string;
  paragraf?: string;
}

export interface Alternativ120 {
  varselMaaneder: 1;
  fratraedelsesdato: string;
  paragraf: string;
  tekst: string;
}

export type OpsigelsesvarselResultat =
  | { status: 'fejl'; fejl: string[] }
  | {
      status: 'gaelder-muligvis-ikke';
      besked: string;
      kilder: Kilde[];
    }
  | {
      status: 'ok';
      /** Arbejdsgiverens varsel i hele måneder (0 hvis varslet er opgjort i dage) */
      varselMaaneder: number;
      /** Kun sat ved prøvetid (14 dage) */
      varselDage: number | null;
      fratraedelsesdato: string;
      /** Fuldt gennemførte måneders anciennitet ved opsigelsen */
      anciennitetMaaneder: number;
      anciennitetTekst: string;
      medarbejdersVarselMaaneder: 1;
      medarbejdersFratraedelsesdato: string;
      alternativ120: Alternativ120 | null;
      fratraedelsesgodtgoerelseMaaneder: 0 | 1 | 3;
      kilder: Kilde[];
      advarsler: Advarsel[];
    };

// ---------------------------------------------------------------------------
// Kalenderhjælpere (rene heltal, ingen tidszone)
// ---------------------------------------------------------------------------

export interface Ymd {
  y: number;
  m: number; // 1-12
  d: number;
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIso(s: string): Ymd | null {
  const match = ISO.exec(s);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

export function formatIso({ y, m, d }: Ymd): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  if (m === 2) return isLeapYear(y) ? 29 : 28;
  return [4, 6, 9, 11].includes(m) ? 30 : 31;
}

/** Lægger måneder til en dato; dagen klippes til månedens sidste dag (31. jan + 1 md = 28./29. feb). */
export function addMonths(date: Ymd, months: number): Ymd {
  const total = date.y * 12 + (date.m - 1) + months;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return { y, m, d: Math.min(date.d, daysInMonth(y, m)) };
}

export function addDays(date: Ymd, days: number): Ymd {
  const t = new Date(Date.UTC(date.y, date.m - 1, date.d + days));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export function compare(a: Ymd, b: Ymd): number {
  return a.y - b.y || a.m - b.m || a.d - b.d;
}

/** Sidste dag i den måned, der ligger `months` måneder efter datoens måned. */
export function endOfMonthAfter(date: Ymd, months: number): Ymd {
  const t = addMonths({ y: date.y, m: date.m, d: 1 }, months);
  return { y: t.y, m: t.m, d: daysInMonth(t.y, t.m) };
}

/** Antal fuldt gennemførte måneder fra `from` til `to` (to >= from). */
export function fullMonthsBetween(from: Ymd, to: Ymd): number {
  let months = (to.y - from.y) * 12 + (to.m - from.m);
  while (months > 0 && compare(addMonths(from, months), to) > 0) months -= 1;
  return months;
}

/** Fuld anciennitet i hele år fra `from` til `to`. */
export function fullYearsBetween(from: Ymd, to: Ymd): number {
  return Math.floor(fullMonthsBetween(from, to) / 12);
}

function anciennitetTekst(months: number): string {
  const aar = Math.floor(months / 12);
  const mdr = months % 12;
  const dele: string[] = [];
  if (aar > 0) dele.push(`${aar} år`);
  if (mdr > 0 || aar === 0) dele.push(`${mdr} ${mdr === 1 ? 'måned' : 'måneder'}`);
  return dele.join(' og ');
}

/** Dags dato som kalenderdato i Europe/Copenhagen (til standardværdi i formularen). */
export function todayCopenhagen(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Copenhagen',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return parts; // en-CA giver ÅÅÅÅ-MM-DD
}

const MAANEDER = [
  'januar', 'februar', 'marts', 'april', 'maj', 'juni',
  'juli', 'august', 'september', 'oktober', 'november', 'december',
];

export function formatDanskDato(iso: string): string {
  const p = parseIso(iso);
  if (!p) return iso;
  return `${p.d}. ${MAANEDER[p.m - 1]} ${p.y}`;
}

// ---------------------------------------------------------------------------
// Regler
// ---------------------------------------------------------------------------

/** Trin i arbejdsgiverens varsel: fra hvilken anciennitet (i måneder) varslet gælder. */
const VARSEL_TRIN: ReadonlyArray<{ fraMaaneder: number; varsel: 1 | 3 | 4 | 5 | 6 }> = [
  { fraMaaneder: 0, varsel: 1 }, // § 2, stk. 2, nr. 1: de første 6 måneder
  { fraMaaneder: 6, varsel: 3 }, // § 2, stk. 2, nr. 2: efter 6 måneders ansættelse
  { fraMaaneder: 36, varsel: 4 }, // § 2, stk. 3: +1 md. efter 3 år
  { fraMaaneder: 72, varsel: 5 }, // efter 6 år
  { fraMaaneder: 108, varsel: 6 }, // efter 9 år (højst 6 md.)
];

export interface VarselMaaneder {
  maaneder: 1 | 3 | 4 | 5 | 6;
  fratraedelse: Ymd;
  /** Sandt hvis stk. 7 hævede varslet til næste trin (fratræden ville ellers falde efter trinnets udløb). */
  haevetAfStk7: boolean;
}

/**
 * Arbejdsgiverens varsel efter § 2, stk. 2, 3 og 7.
 * Stk. 7: opsigelsen må ske så betids, at fratræden med det for en ansættelsesperiode
 * givne varsel kan ske inden periodens udløb. Hvis fratræden med trinnets varsel falder
 * efter trinnets sidste dag (6 måneder, 3, 6 eller 9 år fra ansættelsesdatoen, minus 1 dag),
 * gælder næste trins varsel. Gentages, til varslet er stabilt.
 */
export function beregnVarsel(ansat: Ymd, opsagt: Ymd): VarselMaaneder {
  const start = (i: number) => addMonths(ansat, VARSEL_TRIN[i].fraMaaneder);
  let i = 0;
  while (i + 1 < VARSEL_TRIN.length && compare(opsagt, start(i + 1)) >= 0) i += 1;
  const foerste = i;
  let fratraedelse = endOfMonthAfter(opsagt, VARSEL_TRIN[i].varsel);
  while (i + 1 < VARSEL_TRIN.length && compare(fratraedelse, addDays(start(i + 1), -1)) > 0) {
    i += 1;
    fratraedelse = endOfMonthAfter(opsagt, VARSEL_TRIN[i].varsel);
  }
  return { maaneder: VARSEL_TRIN[i].varsel, fratraedelse, haevetAfStk7: i !== foerste };
}

const KILDE_LOV: Kilde = {
  paragraf: 'Funktionærloven',
  tekst: 'Lovbekendtgørelse nr. 1002 af 24. august 2017 (retsinformation.dk/eli/lta/2017/1002)',
};

export function beregnOpsigelsesvarsel(input: OpsigelsesvarselInput): OpsigelsesvarselResultat {
  const fejl: string[] = [];
  const ansat = parseIso(input.ansaettelsesdato);
  const opsagt = parseIso(input.opsigelsesdato);
  if (!ansat) fejl.push('Ansættelsesdatoen er ikke en gyldig dato.');
  if (!opsagt) fejl.push('Opsigelsesdatoen er ikke en gyldig dato.');
  if (ansat && opsagt && compare(opsagt, ansat) < 0) {
    fejl.push('Opsigelsesdatoen kan ikke ligge før ansættelsesdatoen.');
  }
  if (
    input.alder !== undefined &&
    (!Number.isFinite(input.alder) || input.alder < 14 || input.alder > 100)
  ) {
    fejl.push('Alderen skal være et tal mellem 14 og 100.');
  }
  if (fejl.length > 0 || !ansat || !opsagt) return { status: 'fejl', fejl };

  if (input.funktionaer !== 'ja') {
    return {
      status: 'gaelder-muligvis-ikke',
      besked:
        'Funktionærloven gælder muligvis ikke for medarbejderen. Om en medarbejder er funktionær afhænger af arbejdets art (kontor, handel, teknisk bistand eller ledelse) og af, at vedkommende arbejder mere end 8 timer om ugen og er underlagt arbejdsgiverens instruktioner. Så længe det ikke er afklaret, kan varslet ikke beregnes her. Kontrakt eller overenskomst kan have andre regler.',
      kilder: [{ paragraf: '§ 1', tekst: 'Hvem der er funktionærer, og lovens anvendelsesområde (§ 1, stk. 1-3).' }],
    };
  }

  const kilder: Kilde[] = [];
  const advarsler: Advarsel[] = [];
  const maanederAnciennitet = fullMonthsBetween(ansat, opsagt);

  // --- Arbejdsgiverens varsel ---------------------------------------------
  let varselMaaneder: number;
  let varselDage: number | null = null;
  let fratraedelse: Ymd;

  // Prøvetidens sidste dag: 3 måneder fra ansættelsesdatoen, minus 1 dag.
  const proeveSidsteDag = addDays(addMonths(ansat, 3), -1);
  const normal = beregnVarsel(ansat, opsagt);
  let proeveBrugt = false;
  const iProevetid = !!input.proevetidAftalt && compare(opsagt, proeveSidsteDag) <= 0;

  if (iProevetid) {
    const fratraedeProeve = addDays(opsagt, 14);
    // § 2, stk. 5: forholdet må ikke vedvare ud over 3 måneder.
    if (compare(fratraedeProeve, proeveSidsteDag) <= 0) {
      proeveBrugt = true;
      varselMaaneder = 0;
      varselDage = 14;
      fratraedelse = fratraedeProeve;
      kilder.push({
        paragraf: '§ 2, stk. 5',
        tekst: 'Ansat på prøve, og forholdet vedvarer ikke ud over 3 måneder: mindst 14 dages varsel. Arbejdsgiveren skal kunne godtgøre aftalen om prøve.',
      });
    } else {
      varselMaaneder = normal.maaneder;
      fratraedelse = normal.fratraedelse;
      advarsler.push({
        niveau: 'info',
        paragraf: '§ 2, stk. 5',
        tekst:
          'Prøvetidsreglen (14 dages varsel) kræver, at ansættelsen ikke vedvarer ud over 3 måneder. Da 14 dages varsel fra opsigelsesdatoen ville slutte efter prøvetidens udløb, er det almindelige varsel brugt.',
      });
    }
  } else {
    varselMaaneder = normal.maaneder;
    fratraedelse = normal.fratraedelse;
  }

  if (!proeveBrugt) {
    if (normal.haevetAfStk7) {
      advarsler.push({
        niveau: 'info',
        paragraf: '§ 2, stk. 7',
        tekst:
          'Efter § 2, stk. 7 skal opsigelsen ske så betids, at fratræden kan ske inden udløbet af den ansættelsesperiode, varslet hører til. Fratræden med det korte varsel ville falde efter periodens udløb, så det næste trins længere varsel er brugt.',
      });
    }
    kilder.push({
      paragraf: varselMaaneder === 1 ? '§ 2, stk. 2, nr. 1' : '§ 2, stk. 2, nr. 2 og stk. 3',
      tekst:
        varselMaaneder === 1
          ? 'De første 6 måneder af ansættelsen: 1 måneds varsel til fratræden ved en måneds udgang.'
          : varselMaaneder === 3
            ? 'Efter 6 måneders ansættelse: 3 måneders varsel til fratræden ved en måneds udgang.'
            : `Varslet er forhøjet med 1 måned for hvert tredje ansættelsesår, højst til 6 måneder: her ${varselMaaneder} måneders varsel til fratræden ved en måneds udgang.`,
    });
    kilder.push({
      paragraf: '§ 2, stk. 7',
      tekst:
        'Opsigelsen skal være meddelt skriftligt senest den sidste dag i den måned, efter hvis udløb varslet begynder at løbe. På funktionærens begæring skal arbejdsgiveren skriftligt oplyse årsagen til afskedigelsen.',
    });
  }

  // --- Medarbejderens eget varsel -------------------------------------------
  const medarbejderFratraedelse = endOfMonthAfter(opsagt, 1);
  kilder.push({
    paragraf: '§ 2, stk. 6',
    tekst:
      'Funktionærens egen opsigelse: 1 måneds varsel til ophør ved en måneds udgang. Længere varsel kan kun aftales skriftligt, hvis arbejdsgiverens varsel forlænges tilsvarende.',
  });
  if (iProevetid) {
    advarsler.push({
      niveau: 'info',
      paragraf: '§ 2, stk. 6',
      tekst:
        'Ved prøveansættelse fastsætter loven ikke et bestemt varsel for medarbejderens egen opsigelse (kun at 1 måneds-reglen ikke gælder). Se kontrakten for medarbejderens varsel.',
    });
  }

  // --- Fratrædelsesgodtgørelse (§ 2 a) ---------------------------------------
  // Fratrædelsesdagen er den sidste ansættelsesdag, så anciennitet måles inklusiv den dag.
  const aarVedFratraeden = fullYearsBetween(ansat, addDays(fratraedelse, 1));
  let godtgoerelse: 0 | 1 | 3 = 0;
  if (aarVedFratraeden >= 17) godtgoerelse = 3;
  else if (aarVedFratraeden >= 12) godtgoerelse = 1;
  if (godtgoerelse > 0) {
    kilder.push({
      paragraf: '§ 2 a, stk. 1',
      tekst: `Uafbrudt ansættelse i 12 eller 17 år ved fratræden giver ret til henholdsvis 1 og 3 måneders løn ved fratræden. Vejledende skøn: ${godtgoerelse} ${godtgoerelse === 1 ? 'måneds' : 'måneders'} løn.`,
    });
    advarsler.push({
      niveau: 'vurdering',
      paragraf: '§ 2 a',
      tekst:
        'Fratrædelsesgodtgørelse efter § 2 a forudsætter, at medarbejderen har været uafbrudt beskæftiget i samme virksomhed, og at medarbejderen opsiges (eller uberettiget bortvises, stk. 2). Beløbet er et vejledende skøn. Kontrollér, at ansættelsen er uafbrudt, og få en vurdering ved tvivl.',
    });
  }

  // --- 120-dages-reglen (§ 5, stk. 2): kun som markering ------------------
  let alternativ120: Alternativ120 | null = null;
  if (input.hundredeOgTyveDageAftalt) {
    alternativ120 = {
      varselMaaneder: 1,
      fratraedelsesdato: formatIso(endOfMonthAfter(opsagt, 1)),
      paragraf: '§ 5, stk. 2',
      tekst:
        'Kontrakten indeholder en 120-dages-regel. Hvis betingelserne er opfyldt (skriftlig aftale, løn under sygdom i i alt 120 dage inden for 12 på hinanden følgende måneder, og opsigelsen sker i umiddelbar tilknytning til de 120 dage, mens medarbejderen endnu er syg), kan varslet være 1 måned til fratræden ved en måneds udgang. Her beregnes ikke, om betingelserne er opfyldt.',
    };
    kilder.push({
      paragraf: '§ 5, stk. 2',
      tekst: 'Skriftlig aftale om opsigelse med 1 måneds varsel efter 120 sygedage inden for 12 på hinanden følgende måneder.',
    });
  }

  // --- Advarsler: § 2 b og særlig beskyttelse ---------------------------
  if (maanederAnciennitet >= 12) {
    let maks = 'halvdelen af opsigelsesvarslet';
    if (input.alder !== undefined && input.alder >= 30) maks = 'op til 3 måneders løn';
    const aar = fullYearsBetween(ansat, opsagt);
    if (aar >= 15) maks = 'op til 6 måneders løn';
    else if (aar >= 10) maks = 'op til 4 måneders løn';
    advarsler.push({
      niveau: 'vurdering',
      paragraf: '§ 2 b',
      tekst: `Hvis opsigelsen ikke er rimeligt begrundet i medarbejderens eller virksomhedens forhold, kan medarbejderen have krav på godtgørelse (ved medarbejderens anciennitet højst ${maks}). Om opsigelsen er rimeligt begrundet kræver en konkret vurdering og beregnes ikke her.`,
    });
    if (input.alder === undefined) {
      advarsler.push({
        niveau: 'info',
        paragraf: '§ 2 b, stk. 1',
        tekst: 'Alder er ikke oplyst. Er medarbejderen fyldt 30 år ved opsigelsen, kan godtgørelsen efter § 2 b udgøre op til 3 måneders løn.',
      });
    }
  }

  const sb = input.saerligBeskyttelse ?? {};
  if (sb.graviditetBarsel) {
    advarsler.push({
      niveau: 'vurdering',
      paragraf: '§ 7, stk. 4',
      tekst:
        'Graviditet eller barsel: opsigelse under graviditet eller barsel kræver en konkret vurdering. Efter funktionærloven har medarbejderen ret til fuld løn i opsigelsesperioden, hvis hun opsiges inden barselorlovens begyndelse eller i perioden med halv løn efter § 7, stk. 2 (§ 7, stk. 4). Der kan gælde yderligere beskyttelse, som ikke er beregnet her.',
    });
  }
  if (sb.tillidsrepraesentant) {
    advarsler.push({
      niveau: 'vurdering',
      tekst:
        'Tillidsrepræsentanter har typisk særlig beskyttelse mod opsigelse efter overenskomst eller aftale. Det kræver en konkret vurdering og er ikke beregnet her.',
    });
  }
  if (sb.sygdom) {
    advarsler.push({
      niveau: 'vurdering',
      paragraf: '§ 5, stk. 1',
      tekst:
        'Sygdom: opsigelse under sygdom kræver en konkret vurdering. Sygdom er som udgangspunkt lovligt forfald (§ 5, stk. 1), og om opsigelsen hænger sammen med sygdommen kan få betydning for dens gyldighed.',
    });
  }

  advarsler.push({
    niveau: 'info',
    tekst:
      'Kontrakt, overenskomst eller aftale kan give længere varsel eller bedre vilkår, men ikke ringere end loven (§ 21, stk. 1). Beregningen forudsætter, at ansættelsen har været uafbrudt, og at tjenestebolig ikke indgår (§ 2, stk. 9 fastsætter mindst 3 måneders varsel ved tjenestebolig).',
    paragraf: '§ 21, stk. 1',
  });

  kilder.push(KILDE_LOV);

  return {
    status: 'ok',
    varselMaaneder,
    varselDage,
    fratraedelsesdato: formatIso(fratraedelse),
    anciennitetMaaneder: maanederAnciennitet,
    anciennitetTekst: anciennitetTekst(maanederAnciennitet),
    medarbejdersVarselMaaneder: 1,
    medarbejdersFratraedelsesdato: formatIso(medarbejderFratraedelse),
    alternativ120,
    fratraedelsesgodtgoerelseMaaneder: godtgoerelse,
    kilder,
    advarsler,
  };
}
