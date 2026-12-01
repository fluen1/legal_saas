import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Regressionstest: hver "<lovnavn> § N"-henvisning og hvert lookup_law-kald i
// prompt-filer og mail-skabeloner skal pege på en paragraf, der findes i
// lovdatabasen (src/data/laws). Fanger fx "selskabsloven § 141" brugt som
// generalforsamlingsregel.

const ROOT = path.resolve(__dirname, '..');
const LAWS_DIR = path.join(ROOT, 'data', 'laws');

interface LawMeta {
  id: string;
  shortTitle: string;
  filePath: string;
}

const metadata = JSON.parse(
  fs.readFileSync(path.join(LAWS_DIR, 'metadata.json'), 'utf8')
) as { laws: LawMeta[] };

function normKey(s: string): string {
  return s.toLowerCase();
}

const byName = new Map<string, LawMeta>();
const byId = new Map<string, LawMeta>();
for (const law of metadata.laws) {
  byName.set(normKey(law.shortTitle), law);
  byId.set(law.id, law);
}

const paragraphCache = new Map<string, Set<string>>();
function paragraphsOf(law: LawMeta): Set<string> {
  let set = paragraphCache.get(law.id);
  if (!set) {
    const text = fs.readFileSync(path.join(LAWS_DIR, law.filePath), 'utf8');
    set = new Set<string>();
    for (const m of text.matchAll(/^\*\*§\s*(\d+(?:[a-z](?![a-zæøå]))?)\./gim)) {
      set.add(m[1].replace(/\s+/g, '').toLowerCase());
    }
    paragraphCache.set(law.id, set);
  }
  return set;
}

function norm(n: string): string {
  return n.replace(/\s+/g, '').toLowerCase();
}

interface Citation {
  law: LawMeta;
  para: string;
  source: string;
}

function collectFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const NAME_ALT = metadata.laws
  .map((l) => l.shortTitle)
  .sort((a, b) => b.length - a.length)
  .join('|');
// "Selskabsloven § 76", "ansættelsesbevisloven §§ 53-59", "Bogføringsloven § 3, stk. 1"
const NAME_RE = new RegExp(
  `(${NAME_ALT})\\s+§§?\\s*(\\d+(?:[a-z](?![a-zæøå]))?)(?:\\s*[-–]\\s*(\\d+(?:[a-z](?![a-zæøå]))?))?`,
  'gi'
);
const LOOKUP_RE = /lookup_law\(\s*"([a-z]+)"\s*(?:,\s*"([^"]*)")?\s*\)/g;

export function extractCitations(source: string, file: string): Citation[] {
  const found: Citation[] = [];
  for (const m of source.matchAll(NAME_RE)) {
    const law = byName.get(normKey(m[1]));
    if (!law) continue;
    found.push({ law, para: norm(m[2]), source: `${file}: ${m[0]}` });
    if (m[3]) found.push({ law, para: norm(m[3]), source: `${file}: ${m[0]}` });
  }
  for (const m of source.matchAll(LOOKUP_RE)) {
    const law = byId.get(m[1]);
    if (!law) {
      throw new Error(`${file}: lookup_law refererer til ukendt lov-id "${m[1]}"`);
    }
    if (!m[2]) continue;
    const spec = m[2].replace(/stk\.\s*\d+/gi, '').replace(/nr\.\s*\d+/gi, '');
    for (const n of spec.matchAll(/(\d+(?:[a-z](?![a-zæøå]))?)(?![a-zæøå0-9])/gi)) {
      found.push({ law, para: norm(n[1]), source: `${file}: ${m[0]}` });
    }
  }
  return found;
}

const SCANNED_DIRS = [
  path.join(ROOT, 'lib', 'ai', 'prompts'),
  path.join(ROOT, 'lib', 'email', 'templates'),
];

describe('extractCitations', () => {
  it('finds name-based citations, ranges and lookup_law specs', () => {
    const found = extractCitations(
      'Selskabsloven § 76 og ansættelsesbevisloven §§ 3-13. lookup_law("selskabsloven", "§§ 76, 104-105")',
      'x'
    ).map((c) => `${c.law.id}:${c.para}`);
    expect(found).toEqual(
      expect.arrayContaining([
        'selskabsloven:76',
        'ansaettelsesbevisloven:3',
        'ansaettelsesbevisloven:13',
        'selskabsloven:104',
        'selskabsloven:105',
      ])
    );
  });

  it('kender kun paragraffer, der findes i lovteksten', () => {
    // Indholdsfejl (fx § 141 som generalforsamlingsregel) fanges af specialist-testene nedenfor.
    expect(paragraphsOf(byId.get('selskabsloven')!).has('76')).toBe(true);
    expect(paragraphsOf(byId.get('selskabsloven')!).has('9999')).toBe(false);
  });
});

describe('lovhenvisninger i prompts og mail-skabeloner findes i lovdatabasen', () => {
  const files = SCANNED_DIRS.flatMap((d) => collectFiles(d));

  it('scanner mindst én fil', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    const rel = path.relative(ROOT, file);
    it(rel, () => {
      const source = fs.readFileSync(file, 'utf8');
      const citations = extractCitations(source, rel);
      const missing = citations.filter((c) => !paragraphsOf(c.law).has(c.para));
      expect(missing.map((c) => `${c.source} -> § ${c.para} findes ikke i ${c.law.id}`)).toEqual([]);
    });
  }
});

describe('specialist-prompts: korrekte few-shot-henvisninger', () => {
  const spec = fs.readFileSync(path.join(ROOT, 'lib', 'ai', 'prompts', 'specialist.ts'), 'utf8');

  it('bruger § 76 for generalforsamling og ikke § 140/141', () => {
    expect(spec).toMatch(/Selskabsloven § 76/);
    expect(spec).not.toMatch(/Selskabsloven § 14[01]/);
  });

  it('bruger § 13 til godtgørelse, ikke § 5', () => {
    expect(spec).toMatch(/§ 13/);
    expect(spec).not.toMatch(/\(§ 5\)/);
  });

  it('opfordrer ikke til opdigtede bødebeløb', () => {
    expect(spec).not.toMatch(/bøde op til 50\.000/);
    expect(spec).not.toMatch(/1\.000-25\.000/);
  });
});
