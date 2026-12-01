import { describe, it, expect } from 'vitest';
import { COMPANY, COMPANY_FULL_ADDRESS } from '@/config/company';
import { COMPANY as COMPAT_COMPANY, WIZARD } from '@/config/constants';
import { getFaqs, getWhoIsBehindText, getPriceText, DATA_SAFETY_TEXT } from '@/config/faq';
import { PREMIUM_ENABLED } from '@/config/features';
import {
  AI_TRANSPARENCY_TEXT,
  DISCLAIMER_TEXT,
  LAW_DATABASE_DATE,
  formatDanishDate,
} from '@/lib/utils/constants';

describe('COMPANY', () => {
  it('har de rigtige virksomhedsdata', () => {
    expect(COMPANY.name).toBe('Copenai');
    expect(COMPANY.brand).toBe('Retsklar');
    expect(COMPANY.cvr).toBe('42767107');
    expect(COMPANY_FULL_ADDRESS).toBe('Lyngby Hovedgade 84D, st. tv., 2800 Kongens Lyngby');
    expect(COMPANY.jurist).toBe('Philip Birkenborg Andersen');
  });

  it('constants.COMPANY afledes fra company.ts', () => {
    expect(COMPAT_COMPANY.cvr).toBe(COMPANY.cvr);
    expect(COMPAT_COMPANY.address).toBe(COMPANY_FULL_ADDRESS);
    expect(COMPAT_COMPANY.address).not.toMatch(/Erhvervsstyrelsen/);
  });
});

describe('troværdighedstekster', () => {
  const all = [
    ...getFaqs().map((f) => f.a),
    getWhoIsBehindText(),
    DATA_SAFETY_TEXT,
    DISCLAIMER_TEXT,
    AI_TRANSPARENCY_TEXT,
  ].join('\n');

  it('nævner aldrig CBS eller cand.jur.', () => {
    expect(all).not.toMatch(/CBS/);
    expect(all).not.toMatch(/cand\.jur\./);
    expect(all).toMatch(/Aarhus Universitet/);
  });

  it('lover ikke at data aldrig deles, og har intet blankt ansvarsfraskrivelse', () => {
    expect(all).not.toMatch(/aldrig dine oplysninger/);
    expect(all).not.toMatch(/intet ansvar/);
  });

  it('viser juristens navn med korrekt uddannelse', () => {
    expect(getWhoIsBehindText()).toContain('Philip Birkenborg Andersen, cand.merc.(jur.) fra Aarhus Universitet');
    expect(getWhoIsBehindText()).not.toMatch(/CBS|cand\.jur\./);
  });

  it('AI-gennemsigtighed henviser til lovdatabasens dato fra metadata', () => {
    expect(LAW_DATABASE_DATE).toMatch(/^\d{1,2}\. [a-zæø]+ \d{4}$/);
    expect(AI_TRANSPARENCY_TEXT).toContain('Anthropic Claude');
    expect(AI_TRANSPARENCY_TEXT).toContain(LAW_DATABASE_DATE);
    expect(DISCLAIMER_TEXT).toContain(LAW_DATABASE_DATE);
  });

  it('formatDanishDate formaterer ISO-datoer', () => {
    expect(formatDanishDate('2026-02-24T00:32:22.953Z')).toBe('24. februar 2026');
    expect(formatDanishDate('ugyldig')).toBe('');
  });

  it('antal spørgsmål er konsistent (gratis 5, fuld 25)', () => {
    expect(WIZARD.freeQuestions).toBe(5);
    expect(WIZARD.displayQuestionCount).toBe('25');
    expect(getPriceText()).toContain(`${WIZARD.freeQuestions} spørgsmål`);
    expect(getPriceText()).toContain(`${WIZARD.displayQuestionCount} spørgsmål`);
  });

  it('Premium er skjult som standard', () => {
    expect(PREMIUM_ENABLED).toBe(false);
    expect(getPriceText()).not.toMatch(/Premium/);
  });
});
