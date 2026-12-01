/**
 * Rapport-only kontrol af lovdatabasen mod retsinformation.dk.
 * Skriver ALDRIG til filsystemet (Vercel-funktioner har skrivebeskyttet filsystem):
 * den henter nyeste version pr. lov, sammenligner med den medfølgende metadata.json
 * og returnerer en liste over ændringer. Selve opdateringen køres lokalt med
 * `npx tsx scripts/fetch-laws.ts` og committes (se docs/runbook.md).
 */

import metadata from '@/data/laws/metadata.json';
import { LAWS, resolveLaw } from '@/lib/laws/fetch-laws-core';

export interface LawVersion {
  year: number;
  number: number;
}

export interface LawChange {
  id: string;
  current: LawVersion | null;
  latest: LawVersion;
  title: string;
}

export interface LawCheckReport {
  changed: LawChange[];
  unchanged: string[];
  errors: string[];
}

/** Ren sammenligning: er den fundne version en anden end den vi har? */
export function diffLawVersion(
  id: string,
  current: LawVersion | null | undefined,
  latest: LawVersion & { title: string }
): LawChange | null {
  if (current && current.year === latest.year && current.number === latest.number) return null;
  return { id, current: current ?? null, latest: { year: latest.year, number: latest.number }, title: latest.title };
}

export function formatLawReport(report: LawCheckReport): string {
  const lines: string[] = [];
  if (report.changed.length > 0) {
    lines.push('Nyere version fundet (opdatér lokalt og commit):');
    for (const c of report.changed) {
      const cur = c.current ? `${c.current.year}/${c.current.number}` : 'ingen';
      lines.push(`- ${c.id}: ${cur} -> ${c.latest.year}/${c.latest.number} (${c.title})`);
    }
  }
  if (report.errors.length > 0) {
    lines.push('', `Kunne ikke kontrolleres: ${report.errors.join(', ')}`);
  }
  lines.push('', `Uændrede: ${report.unchanged.length}`);
  lines.push('', 'Opdatering: kør `npx tsx scripts/fetch-laws.ts` lokalt, gennemgå diff og commit.');
  return lines.join('\n');
}

export async function checkLawUpdates(onLog: (msg: string) => void = () => {}): Promise<LawCheckReport> {
  const current = new Map(
    (metadata as { laws: Array<{ id: string; year: number; number: number }> }).laws.map((l) => [l.id, l])
  );
  const report: LawCheckReport = { changed: [], unchanged: [], errors: [] };

  for (const spec of LAWS) {
    const resolved = await resolveLaw(spec);
    if (!resolved) {
      report.errors.push(spec.id);
      onLog(`Kunne ikke finde ${spec.id}`);
      continue;
    }
    const change = diffLawVersion(spec.id, current.get(spec.id), {
      year: resolved.year,
      number: resolved.number,
      title: resolved.title,
    });
    if (change) {
      report.changed.push(change);
      onLog(`Ændring: ${spec.id}`);
    } else {
      report.unchanged.push(spec.id);
    }
  }
  return report;
}
