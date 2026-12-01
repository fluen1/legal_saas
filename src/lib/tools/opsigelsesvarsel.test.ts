import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  beregnOpsigelsesvarsel,
  endOfMonthAfter,
  formatDanskDato,
  fullMonthsBetween,
  parseIso,
  todayCopenhagen,
  beregnVarsel,
  type OpsigelsesvarselInput,
} from './opsigelsesvarsel';

function ok(partial: Partial<OpsigelsesvarselInput> & Pick<OpsigelsesvarselInput, 'ansaettelsesdato' | 'opsigelsesdato'>) {
  const res = beregnOpsigelsesvarsel({ funktionaer: 'ja', ...partial });
  if (res.status !== 'ok') throw new Error(`Forventede ok, fik ${res.status}`);
  return res;
}

// [beskrivelse, ansat, opsagt, varselMdr, fratraedelse]
const varselTabel: Array<[string, string, string, number, string]> = [
  ['første 6 mdr., midt i måneden', '2024-01-01', '2024-03-15', 1, '2024-04-30'],
  ['måned 5 (sidste dag): 1 md. udløber inden for de 6 mdr.', '2024-01-01', '2024-05-31', 1, '2024-06-30'],
  ['måned 6 (første dag): stk. 7 giver 3 md.', '2024-01-01', '2024-06-01', 3, '2024-09-30'],
  ['måned 6 (sidste dag): stk. 7 giver 3 md.', '2024-01-01', '2024-06-30', 3, '2024-09-30'],
  ['præcis 6 måneder', '2024-01-01', '2024-07-01', 3, '2024-10-31'],
  ['dag efter 6 måneder', '2024-01-01', '2024-07-02', 3, '2024-10-31'],
  ['ansat 31. jan., opsagt 30. jun.: 1 md. (31. jul.) ligger efter de 6 mdr. (30. jul.)', '2024-01-31', '2024-06-30', 3, '2024-09-30'],
  ['ansat 31. jan., opsagt 31. maj: 1 md. (30. jun.) inden for de 6 mdr.', '2024-01-31', '2024-05-31', 1, '2024-06-30'],
  ['ansat 31. jan., opsagt 30. jul.: efter 6 mdr.', '2024-01-31', '2024-07-30', 3, '2024-10-31'],
  ['ansat midt i måneden, opsagt 31. maj: 1 md. udløber 30. jun.', '2024-01-15', '2024-05-31', 1, '2024-06-30'],
  ['ansat midt i måneden, opsagt 1. jun.: 1 md. (30. jun.) ville nå 31. jul. efter de 6 mdr. (14. jul.)', '2024-01-15', '2024-06-01', 3, '2024-09-30'],
  ['ansat midt i måneden, opsagt 14. maj', '2024-01-15', '2024-05-14', 1, '2024-06-30'],
  ['ansat 31. jan., 6 mdr. nået 31. jul.', '2024-01-31', '2024-07-31', 3, '2024-10-31'],
  ['skudår: ansat 31. aug., 6 mdr. præcis 29. feb.', '2023-08-31', '2024-02-29', 3, '2024-05-31'],
  ['skudår: ansat 31. aug., dagen før 6 mdr.', '2023-08-31', '2024-02-28', 3, '2024-05-31'],
  ['ikke skudår: ansat 31. aug., 6 mdr. præcis 28. feb.', '2022-08-31', '2023-02-28', 3, '2023-05-31'],
  ['opsagt samme dag som ansat', '2024-05-15', '2024-05-15', 1, '2024-06-30'],
  ['ca. 1 år', '2023-03-10', '2024-04-20', 3, '2024-07-31'],
  ['2 år 8 mdr. 29 dage (under grænsen)', '2022-01-01', '2024-09-30', 3, '2024-12-31'],
  ['præcis 2 år 9 mdr.', '2022-01-01', '2024-10-01', 4, '2025-02-28'],
  ['over 2 år 9 mdr., sidste dag i måneden', '2022-01-01', '2024-10-31', 4, '2025-02-28'],
  ['3-års-grænsen ved ansættelsesdato 31.: 3 md. (31. mar.) ligger efter udløbet 30. mar.', '2022-03-31', '2024-12-30', 4, '2025-04-30'],
  ['ansat 1. i måneden, opsagt 30. sep. før 3 år: 3 md. udløber 31. dec.', '2022-01-01', '2024-09-30', 3, '2024-12-31'],
  ['ansat midt i måneden, 3-års-trin: opsagt 15. okt. giver 4 md.', '2022-01-15', '2024-10-15', 4, '2025-02-28'],
  ['ansat midt i måneden, 3-års-trin: opsagt 14. sep. giver 3 md.', '2022-01-15', '2024-09-14', 3, '2024-12-31'],
  ['ansat midt i måneden, 6-års-trin: opsagt 1. sep. giver 5 md.', '2018-01-15', '2023-09-01', 5, '2024-02-29'],
  ['ansat midt i måneden, 6-års-trin: opsagt 31. aug. giver 4 md.', '2018-01-15', '2023-08-31', 4, '2023-12-31'],
  ['ansat midt i måneden, 9-års-trin: opsagt 1. aug. giver 6 md.', '2015-01-15', '2023-08-01', 6, '2024-02-29'],
  ['ansat midt i måneden, 9-års-trin: opsagt 31. jul. giver 5 md.', '2015-01-15', '2023-07-31', 5, '2023-12-31'],
  ['5 år 7 mdr. 30 dage (under grænsen)', '2020-01-01', '2025-08-31', 4, '2025-12-31'],
  ['præcis 5 år 8 mdr.', '2020-01-01', '2025-09-01', 5, '2026-02-28'],
  ['5 år 8 mdr. + 1 dag', '2020-01-01', '2025-09-02', 5, '2026-02-28'],
  ['8 år 6 mdr. 30 dage (under grænsen)', '2015-01-01', '2023-07-31', 5, '2023-12-31'],
  ['præcis 8 år 7 mdr.', '2015-01-01', '2023-08-01', 6, '2024-02-29'],
  ['20 år (maks. 6 mdr.)', '2000-01-01', '2020-06-15', 6, '2020-12-31'],
  ['opsagt 31. i måneden, 3 mdr.', '2023-01-01', '2024-01-31', 3, '2024-04-30'],
  ['årsskifte, 3 mdr.', '2023-01-01', '2024-12-15', 3, '2025-03-31'],
  ['årsskifte, 4 mdr.', '2020-01-01', '2023-11-30', 4, '2024-03-31'],
  ['fratræden i februar, ikke skudår', '2022-01-01', '2022-11-15', 3, '2023-02-28'],
  ['fratræden i februar, skudår', '2023-01-01', '2023-11-15', 3, '2024-02-29'],
  ['opsagt 29. feb. i skudår, 1 mdr.', '2024-02-01', '2024-02-29', 1, '2024-03-31'],
  ['opsagt 1. jan., 1 mdr.', '2024-12-01', '2025-01-01', 1, '2025-02-28'],
  ['opsagt 31. dec., 3 mdr.', '2023-01-01', '2024-12-31', 3, '2025-03-31'],
];

describe('beregnOpsigelsesvarsel: arbejdsgiverens varsel (§ 2, stk. 2, 3 og 7)', () => {
  it.each(varselTabel)('%s', (_navn, ansat, opsagt, mdr, fratraeden) => {
    const res = ok({ ansaettelsesdato: ansat, opsigelsesdato: opsagt });
    expect(res.varselMaaneder).toBe(mdr);
    expect(res.varselDage).toBeNull();
    expect(res.fratraedelsesdato).toBe(fratraeden);
  });

  it('henviser til § 2, stk. 2 nr. 1 i de første 6 måneder', () => {
    const res = ok({ ansaettelsesdato: '2024-01-01', opsigelsesdato: '2024-03-01' });
    expect(res.kilder.map((k) => k.paragraf)).toContain('§ 2, stk. 2, nr. 1');
  });

  it('henviser til § 2, stk. 2 nr. 2 og stk. 3 efter 6 måneder', () => {
    const res = ok({ ansaettelsesdato: '2023-01-01', opsigelsesdato: '2024-01-01' });
    expect(res.kilder.map((k) => k.paragraf)).toContain('§ 2, stk. 2, nr. 2 og stk. 3');
    expect(res.kilder.map((k) => k.paragraf)).toContain('§ 2, stk. 7');
  });

  it('opgiver anciennitet i hele måneder og som tekst', () => {
    const res = ok({ ansaettelsesdato: '2020-01-01', opsigelsesdato: '2025-09-01' });
    expect(res.anciennitetMaaneder).toBe(68);
    expect(res.anciennitetTekst).toBe('5 år og 8 måneder');
  });
});

describe('prøvetid (§ 2, stk. 5)', () => {
  it('14 dages varsel i prøvetiden', () => {
    const res = ok({ ansaettelsesdato: '2024-01-10', opsigelsesdato: '2024-02-01', proevetidAftalt: true });
    expect(res.varselDage).toBe(14);
    expect(res.varselMaaneder).toBe(0);
    expect(res.fratraedelsesdato).toBe('2024-02-15');
    expect(res.kilder.map((k) => k.paragraf)).toContain('§ 2, stk. 5');
  });

  it('prøvetid ikke aftalt giver almindeligt varsel', () => {
    const res = ok({ ansaettelsesdato: '2024-01-10', opsigelsesdato: '2024-02-01', proevetidAftalt: false });
    expect(res.varselMaaneder).toBe(1);
    expect(res.fratraedelsesdato).toBe('2024-03-31');
  });

  it('14 dage slutter præcis på prøvetidens sidste dag (9. apr.)', () => {
    const res = ok({ ansaettelsesdato: '2024-01-10', opsigelsesdato: '2024-03-26', proevetidAftalt: true });
    expect(res.varselDage).toBe(14);
    expect(res.fratraedelsesdato).toBe('2024-04-09');
  });

  it('14 dage slutter dagen efter prøvetidens sidste dag: almindeligt varsel', () => {
    const res = ok({ ansaettelsesdato: '2024-01-10', opsigelsesdato: '2024-03-27', proevetidAftalt: true });
    expect(res.varselDage).toBeNull();
    expect(res.varselMaaneder).toBe(1);
    expect(res.fratraedelsesdato).toBe('2024-04-30');
  });

  it('opsagt på prøvetidens sidste dag (9. apr.) falder tilbage; 10. apr. er uden for prøvetid', () => {
    const sidste = ok({ ansaettelsesdato: '2024-01-10', opsigelsesdato: '2024-04-09', proevetidAftalt: true });
    expect(sidste.varselDage).toBeNull();
    const efter = ok({ ansaettelsesdato: '2024-01-10', opsigelsesdato: '2024-04-10', proevetidAftalt: true });
    expect(efter.advarsler.some((a) => a.paragraf === '§ 2, stk. 5')).toBe(false);
  });

  it('14 dage ville slutte efter prøvetiden: almindeligt varsel og advarsel', () => {
    const res = ok({ ansaettelsesdato: '2024-01-10', opsigelsesdato: '2024-04-09', proevetidAftalt: true });
    expect(res.varselDage).toBeNull();
    expect(res.varselMaaneder).toBe(1);
    expect(res.fratraedelsesdato).toBe('2024-05-31');
    expect(res.advarsler.some((a) => a.paragraf === '§ 2, stk. 5')).toBe(true);
  });

  it('opsagt efter 3 måneder: prøvetid gælder ikke', () => {
    const res = ok({ ansaettelsesdato: '2024-01-10', opsigelsesdato: '2024-04-10', proevetidAftalt: true });
    expect(res.varselDage).toBeNull();
    expect(res.varselMaaneder).toBe(1);
  });

  it('skudårsdag medregnes i 14 dage', () => {
    const res = ok({ ansaettelsesdato: '2023-12-01', opsigelsesdato: '2024-02-15', proevetidAftalt: true });
    expect(res.fratraedelsesdato).toBe('2024-02-29');
  });

  it('skudår: 14 dage går ud over prøvetiden og falder tilbage', () => {
    const res = ok({ ansaettelsesdato: '2023-12-01', opsigelsesdato: '2024-02-20', proevetidAftalt: true });
    expect(res.varselDage).toBeNull();
    expect(res.fratraedelsesdato).toBe('2024-03-31');
  });

  it('prøvetid over månedsskifte', () => {
    const res = ok({ ansaettelsesdato: '2024-11-20', opsigelsesdato: '2024-12-25', proevetidAftalt: true });
    expect(res.fratraedelsesdato).toBe('2025-01-08');
  });
});

describe('medarbejderens varsel (§ 2, stk. 6)', () => {
  it.each([
    ['2024-01-15', '2024-02-29'],
    ['2024-12-31', '2025-01-31'],
    ['2023-01-01', '2023-02-28'],
    ['2023-12-01', '2024-01-31'],
  ])('opsagt %s giver fratræden %s', (opsagt, fratraeden) => {
    const res = ok({ ansaettelsesdato: '2020-01-01', opsigelsesdato: opsagt });
    expect(res.medarbejdersVarselMaaneder).toBe(1);
    expect(res.medarbejdersFratraedelsesdato).toBe(fratraeden);
    expect(res.kilder.map((k) => k.paragraf)).toContain('§ 2, stk. 6');
  });
});

describe('fratrædelsesgodtgørelse (§ 2 a)', () => {
  it.each([
    ['præcis 12 år: ansat 1. mar. 2011, fratræden 28. feb. 2023', '2011-03-01', '2022-08-31', 1],
    ['12 år minus 1 dag: ansat 2. mar. 2011, fratræden 28. feb. 2023', '2011-03-02', '2022-08-31', 0],
    ['præcis 17 år: ansat 1. mar. 2006, fratræden 28. feb. 2023', '2006-03-01', '2022-08-31', 3],
    ['17 år minus 1 dag: ansat 2. mar. 2006, fratræden 28. feb. 2023', '2006-03-02', '2022-08-31', 1],
    ['12½ år', '2010-09-01', '2022-08-15', 1],
    ['12 år, klart over', '2010-01-01', '2022-02-10', 1],
    ['16 år', '2006-01-01', '2022-02-10', 1],
    ['17 år ved fratræden', '2005-01-01', '2022-02-10', 3],
    ['20 år', '2000-01-01', '2020-06-15', 3],
    ['under 12 år', '2020-01-01', '2024-01-01', 0],
  ])('%s', (_navn, ansat, opsagt, forventet) => {
    const res = ok({ ansaettelsesdato: ansat, opsigelsesdato: opsagt });
    expect(res.fratraedelsesgodtgoerelseMaaneder).toBe(forventet);
    if (forventet > 0) expect(res.kilder.map((k) => k.paragraf)).toContain('§ 2 a, stk. 1');
  });

  it('advarslen nævner ikke pensionsundtagelser, men kræver uafbrudt ansættelse', () => {
    const res = ok({ ansaettelsesdato: '2000-01-01', opsigelsesdato: '2020-06-15' });
    const a = res.advarsler.find((x) => x.paragraf === '§ 2 a');
    expect(a?.tekst).not.toContain('pension');
    expect(a?.tekst).toContain('uafbrudt');
  });
});

describe('120-dages-reglen (§ 5, stk. 2): kun markering', () => {
  it('uden aftale: ingen markering', () => {
    const res = ok({ ansaettelsesdato: '2020-01-01', opsigelsesdato: '2024-03-15' });
    expect(res.alternativ120).toBeNull();
  });

  it('med aftale: markering, men hovedvarslet ændres ikke', () => {
    const uden = ok({ ansaettelsesdato: '2020-01-01', opsigelsesdato: '2024-03-15' });
    const med = ok({ ansaettelsesdato: '2020-01-01', opsigelsesdato: '2024-03-15', hundredeOgTyveDageAftalt: true });
    expect(med.varselMaaneder).toBe(uden.varselMaaneder);
    expect(med.fratraedelsesdato).toBe(uden.fratraedelsesdato);
    expect(med.alternativ120?.paragraf).toBe('§ 5, stk. 2');
    expect(med.alternativ120?.varselMaaneder).toBe(1);
    expect(med.alternativ120?.fratraedelsesdato).toBe('2024-04-30');
  });
});

describe('advarsler', () => {
  it('§ 2 b nævnes først ved mindst 1 års anciennitet', () => {
    const under = ok({ ansaettelsesdato: '2024-01-01', opsigelsesdato: '2024-12-31' });
    const over = ok({ ansaettelsesdato: '2024-01-01', opsigelsesdato: '2025-01-01' });
    expect(under.advarsler.some((a) => a.paragraf === '§ 2 b')).toBe(false);
    expect(over.advarsler.some((a) => a.paragraf === '§ 2 b')).toBe(true);
  });

  it('§ 2 b: alder 30 giver 3 måneders løn; 10 og 15 års ancienniteter hæver loftet', () => {
    const a30 = ok({ ansaettelsesdato: '2020-01-01', opsigelsesdato: '2024-01-01', alder: 35 });
    expect(a30.advarsler.find((a) => a.paragraf === '§ 2 b')?.tekst).toContain('3 måneders løn');
    const a10 = ok({ ansaettelsesdato: '2014-01-01', opsigelsesdato: '2024-01-01', alder: 45 });
    expect(a10.advarsler.find((a) => a.paragraf === '§ 2 b')?.tekst).toContain('4 måneders løn');
    const a15 = ok({ ansaettelsesdato: '2009-01-01', opsigelsesdato: '2024-01-01', alder: 55 });
    expect(a15.advarsler.find((a) => a.paragraf === '§ 2 b')?.tekst).toContain('6 måneders løn');
  });

  it('manglende alder giver oplysning om 30-årsgrænsen', () => {
    const res = ok({ ansaettelsesdato: '2020-01-01', opsigelsesdato: '2024-01-01' });
    expect(res.advarsler.some((a) => a.paragraf === '§ 2 b, stk. 1')).toBe(true);
  });

  it('graviditet/barsel kræver vurdering og henviser til § 7, stk. 4', () => {
    const res = ok({ ansaettelsesdato: '2020-01-01', opsigelsesdato: '2024-01-01', saerligBeskyttelse: { graviditetBarsel: true } });
    const a = res.advarsler.find((x) => x.paragraf === '§ 7, stk. 4');
    expect(a?.niveau).toBe('vurdering');
    expect(a?.tekst).toContain('vurdering');
  });

  it('tillidsrepræsentant kræver vurdering uden paragrafhenvisning', () => {
    const res = ok({ ansaettelsesdato: '2020-01-01', opsigelsesdato: '2024-01-01', saerligBeskyttelse: { tillidsrepraesentant: true } });
    const a = res.advarsler.find((x) => x.tekst.includes('Tillidsrepræsentanter'));
    expect(a?.niveau).toBe('vurdering');
    expect(a?.paragraf).toBeUndefined();
  });

  it('sygdom kræver vurdering (§ 5, stk. 1)', () => {
    const res = ok({ ansaettelsesdato: '2020-01-01', opsigelsesdato: '2024-01-01', saerligBeskyttelse: { sygdom: true } });
    expect(res.advarsler.find((x) => x.paragraf === '§ 5, stk. 1')?.niveau).toBe('vurdering');
  });

  it('ingen særlig beskyttelse giver ingen af de tre advarsler', () => {
    const res = ok({ ansaettelsesdato: '2020-01-01', opsigelsesdato: '2024-01-01' });
    expect(res.advarsler.some((x) => x.paragraf === '§ 7, stk. 4' || x.paragraf === '§ 5, stk. 1')).toBe(false);
  });

  it('alle paragrafhenvisninger er fra den kendte, kontrollerede liste', () => {
    const tilladt = new Set([
      '§ 2, stk. 5', '§ 2, stk. 6', '§ 2 a', '§ 2 b', '§ 2 b, stk. 1', '§ 2 a, stk. 1',
      '§ 2, stk. 7', '§ 5, stk. 1', '§ 5, stk. 2', '§ 7, stk. 4', '§ 21, stk. 1',
    ]);
    const res = ok({
      ansaettelsesdato: '2000-01-01',
      opsigelsesdato: '2020-06-15',
      proevetidAftalt: true,
      hundredeOgTyveDageAftalt: true,
      saerligBeskyttelse: { graviditetBarsel: true, sygdom: true, tillidsrepraesentant: true },
    });
    for (const a of res.advarsler) if (a.paragraf) expect(tilladt.has(a.paragraf)).toBe(true);
  });
});

describe('funktionær ja/nej/ved ikke', () => {
  it.each(['nej', 'ved-ikke'] as const)('%s stopper med besked', (svar) => {
    const res = beregnOpsigelsesvarsel({ ansaettelsesdato: '2020-01-01', opsigelsesdato: '2024-01-01', funktionaer: svar });
    expect(res.status).toBe('gaelder-muligvis-ikke');
    if (res.status === 'gaelder-muligvis-ikke') {
      expect(res.besked).toContain('Funktionærloven gælder muligvis ikke');
      expect('fratraedelsesdato' in res).toBe(false);
    }
  });
});

describe('validering', () => {
  it.each([
    ['ugyldig dato 30. februar', '2024-02-30', '2024-05-01'],
    ['29. februar i ikke-skudår', '2023-02-29', '2024-05-01'],
    ['forkert format', '01-01-2024', '2024-05-01'],
    ['tom ansættelsesdato', '', '2024-05-01'],
    ['måned 13', '2024-13-01', '2024-05-01'],
    ['opsigelse før ansættelse', '2024-05-02', '2024-05-01'],
    ['ugyldig opsigelsesdato', '2024-01-01', 'i dag'],
  ])('%s giver fejl', (_navn, ansat, opsagt) => {
    const res = beregnOpsigelsesvarsel({ ansaettelsesdato: ansat, opsigelsesdato: opsagt, funktionaer: 'ja' });
    expect(res.status).toBe('fejl');
    if (res.status === 'fejl') expect(res.fejl.length).toBeGreaterThan(0);
  });

  it('urealistisk alder giver fejl', () => {
    const res = beregnOpsigelsesvarsel({ ansaettelsesdato: '2020-01-01', opsigelsesdato: '2024-01-01', funktionaer: 'ja', alder: 5 });
    expect(res.status).toBe('fejl');
  });

  it('validering sker før funktionær-stop', () => {
    const res = beregnOpsigelsesvarsel({ ansaettelsesdato: 'x', opsigelsesdato: '2024-01-01', funktionaer: 'nej' });
    expect(res.status).toBe('fejl');
  });
});

describe('datohjælpere', () => {
  it('beregnVarsel: stk. 7 hæver varslet og markerer det', () => {
    const ansat = { y: 2024, m: 1, d: 1 };
    const hævet = beregnVarsel(ansat, { y: 2024, m: 6, d: 1 });
    expect(hævet.maaneder).toBe(3);
    expect(hævet.haevetAfStk7).toBe(true);
    const ikke = beregnVarsel(ansat, { y: 2024, m: 5, d: 31 });
    expect(ikke.maaneder).toBe(1);
    expect(ikke.haevetAfStk7).toBe(false);
  });

  it('addMonths klipper til månedens sidste dag', () => {
    expect(addMonths({ y: 2024, m: 1, d: 31 }, 1)).toEqual({ y: 2024, m: 2, d: 29 });
    expect(addMonths({ y: 2023, m: 1, d: 31 }, 1)).toEqual({ y: 2023, m: 2, d: 28 });
    expect(addMonths({ y: 2024, m: 11, d: 30 }, 3)).toEqual({ y: 2025, m: 2, d: 28 });
    expect(addMonths({ y: 2024, m: 3, d: 15 }, -3)).toEqual({ y: 2023, m: 12, d: 15 });
  });

  it('addDays krydser måneds- og årsskifte og skudårsdag', () => {
    expect(addDays({ y: 2024, m: 12, d: 25 }, 14)).toEqual({ y: 2025, m: 1, d: 8 });
    expect(addDays({ y: 2024, m: 2, d: 28 }, 1)).toEqual({ y: 2024, m: 2, d: 29 });
    expect(addDays({ y: 2023, m: 2, d: 28 }, 1)).toEqual({ y: 2023, m: 3, d: 1 });
  });

  it('endOfMonthAfter', () => {
    expect(endOfMonthAfter({ y: 2024, m: 1, d: 31 }, 1)).toEqual({ y: 2024, m: 2, d: 29 });
    expect(endOfMonthAfter({ y: 2024, m: 11, d: 5 }, 3)).toEqual({ y: 2025, m: 2, d: 28 });
  });

  it('fullMonthsBetween', () => {
    expect(fullMonthsBetween({ y: 2024, m: 1, d: 31 }, { y: 2024, m: 2, d: 29 })).toBe(1);
    expect(fullMonthsBetween({ y: 2024, m: 1, d: 15 }, { y: 2024, m: 2, d: 14 })).toBe(0);
    expect(fullMonthsBetween({ y: 2020, m: 1, d: 1 }, { y: 2025, m: 9, d: 1 })).toBe(68);
  });

  it('parseIso afviser ugyldige datoer', () => {
    expect(parseIso('2024-02-29')).toEqual({ y: 2024, m: 2, d: 29 });
    expect(parseIso('2100-02-29')).toBeNull();
    expect(parseIso('2000-02-29')).not.toBeNull();
  });

  it('formatDanskDato', () => {
    expect(formatDanskDato('2024-02-29')).toBe('29. februar 2024');
    expect(formatDanskDato('ugyldig')).toBe('ugyldig');
  });

  it('todayCopenhagen følger dansk tid, vinter og sommer', () => {
    expect(todayCopenhagen(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
    expect(todayCopenhagen(new Date('2026-06-30T22:30:00Z'))).toBe('2026-07-01');
    expect(todayCopenhagen(new Date('2026-06-30T21:30:00Z'))).toBe('2026-06-30');
  });
});
