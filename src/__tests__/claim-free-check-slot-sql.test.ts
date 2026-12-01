import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

/**
 * Kører den rigtige migration 014 (claim_free_check_slot) mod en ægte Postgres
 * (PGlite, WASM), så glidende vindue, IP-/e-mail-tælling, dagligt loft,
 * first_hit og retry_after er testet i selve SQL'en og ikke kun i TS-wrapperen.
 */

const LIMITS = { ip: 6, ipWin: 3600, email: 3, emailWin: 86400 };

let db: PGlite;

async function claim(ip: string, email: string, cap = 200) {
  const res = await db.query<{ r: Record<string, unknown> }>(
    `select public.claim_free_check_slot($1,$2,$3,$4,$5,$6,$7) as r`,
    [ip, email, LIMITS.ip, LIMITS.ipWin, LIMITS.email, LIMITS.emailWin, cap]
  );
  return res.rows[0].r as {
    allowed: boolean;
    reason: string | null;
    retry_after_seconds: number;
    first_hit: boolean;
  };
}

async function backdate(kind: string, keyHash: string, secondsAgo: number, count = 1) {
  for (let i = 0; i < count; i++) {
    await db.query(
      `insert into usage_events (kind, key_hash, created_at) values ($1,$2, now() - make_interval(secs => $3))`,
      [kind, keyHash, secondsAgo]
    );
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
  `);
  const sql = readFileSync(join(process.cwd(), 'supabase/migrations/014_rate_limit_usage.sql'), 'utf-8');
  await db.exec(sql);
}, 60_000);

beforeEach(async () => {
  await db.exec('truncate usage_events restart identity');
});

afterAll(async () => {
  await db.close();
});

describe('claim_free_check_slot (SQL)', () => {
  it('allows and records ip, email and pipeline_run', async () => {
    const r = await claim('ip1', 'em1');
    expect(r.allowed).toBe(true);
    const { rows } = await db.query<{ kind: string }>('select kind from usage_events order by id');
    expect(rows.map((x) => x.kind).sort()).toEqual(['email', 'ip', 'pipeline_run']);
  });

  it('rejects the 4th request for the same e-mail within 24 h and reports retry_after', async () => {
    for (let i = 0; i < 3; i++) expect((await claim(`ip${i}`, 'em1')).allowed).toBe(true);
    const r = await claim('ipX', 'em1');
    expect(r).toMatchObject({ allowed: false, reason: 'email_limit', first_hit: false });
    expect(r.retry_after_seconds).toBeGreaterThan(86000);
    expect(r.retry_after_seconds).toBeLessThanOrEqual(86400);
  });

  it('rejects the 7th request from the same IP within 1 h', async () => {
    for (let i = 0; i < 6; i++) expect((await claim('ip1', `em${i}`)).allowed).toBe(true);
    const r = await claim('ip1', 'emNew');
    expect(r).toMatchObject({ allowed: false, reason: 'ip_limit' });
    expect(r.retry_after_seconds).toBeGreaterThan(3500);
  });

  it('slides the window: events older than the window no longer count', async () => {
    await backdate('email', 'em1', 86400 + 60, 3); // lige uden for 24 h
    expect((await claim('ip1', 'em1')).allowed).toBe(true);

    await backdate('ip', 'ip2', 3600 + 60, 6); // lige uden for 1 h
    expect((await claim('ip2', 'em2')).allowed).toBe(true);
  });

  it('retry_after follows the oldest event in the window', async () => {
    await backdate('email', 'em1', 86400 - 120, 1); // udløber om ca. 120 s
    await backdate('email', 'em1', 100, 2);
    const r = await claim('ip1', 'em1');
    expect(r.reason).toBe('email_limit');
    expect(r.retry_after_seconds).toBeGreaterThanOrEqual(119);
    expect(r.retry_after_seconds).toBeLessThanOrEqual(121);
  });

  it('does not consume a slot when rejected', async () => {
    await backdate('email', 'em1', 10, 3);
    const before = await db.query<{ n: number }>('select count(*)::int as n from usage_events');
    await claim('ip1', 'em1');
    const after = await db.query<{ n: number }>('select count(*)::int as n from usage_events');
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });

  it('enforces the global daily cap and flags first_hit only once', async () => {
    expect((await claim('ip1', 'em1', 2)).allowed).toBe(true);
    expect((await claim('ip2', 'em2', 2)).allowed).toBe(true);

    const first = await claim('ip3', 'em3', 2);
    expect(first).toMatchObject({ allowed: false, reason: 'daily_cap', first_hit: true });
    expect(first.retry_after_seconds).toBeGreaterThan(0);

    const second = await claim('ip4', 'em4', 2);
    expect(second).toMatchObject({ allowed: false, reason: 'daily_cap', first_hit: false });
  });

  it('cap 0 closes the free check completely', async () => {
    const r = await claim('ip1', 'em1', 0);
    expect(r).toMatchObject({ allowed: false, reason: 'daily_cap' });
  });

  it('daily cap counts only the last 24 h', async () => {
    await backdate('pipeline_run', '', 86400 + 60, 5);
    expect((await claim('ip1', 'em1', 5)).allowed).toBe(true);
  });

  it('is not callable by anon or authenticated', async () => {
    for (const role of ['anon', 'authenticated']) {
      await expect(
        db.query(
          `select has_function_privilege('${role}', 'public.claim_free_check_slot(text,text,int,int,int,int,int)', 'execute') as ok`
        ).then((r) => (r.rows[0] as { ok: boolean }).ok)
      ).resolves.toBe(false);
    }
    const svc = await db.query<{ ok: boolean }>(
      `select has_function_privilege('service_role', 'public.claim_free_check_slot(text,text,int,int,int,int,int)', 'execute') as ok`
    );
    expect(svc.rows[0].ok).toBe(true);
  });
});
