import { describe, it, expect, vi } from 'vitest';
import {
  DEFAULT_DAILY_CAP,
  FREE_CHECK_LIMITS,
  claimFreeCheckSlot,
  getClientIp,
  getDailyCap,
  hashIdentifier,
  slotRejectionMessage,
  slotRejectionStatus,
} from '@/lib/free-check-limit';

function fakeClient(result: { data: unknown; error: unknown } | Error) {
  const rpc = vi.fn(async () => {
    if (result instanceof Error) throw result;
    return result;
  });
  return { rpc };
}

describe('getDailyCap', () => {
  it('defaults to 200', () => {
    expect(getDailyCap(undefined)).toBe(DEFAULT_DAILY_CAP);
    expect(getDailyCap('')).toBe(200);
  });
  it('parses valid integers, including 0 (closed)', () => {
    expect(getDailyCap('50')).toBe(50);
    expect(getDailyCap('0')).toBe(0);
  });
  it('falls back on invalid values', () => {
    expect(getDailyCap('abc')).toBe(200);
    expect(getDailyCap('-5')).toBe(200);
    expect(getDailyCap('1.5')).toBe(200);
  });
});

describe('hashIdentifier', () => {
  it('is deterministic, case-insensitive and salted', () => {
    expect(hashIdentifier('A@b.dk', 's')).toBe(hashIdentifier(' a@b.dk ', 's'));
    expect(hashIdentifier('a@b.dk', 's1')).not.toBe(hashIdentifier('a@b.dk', 's2'));
    expect(hashIdentifier('1.2.3.4', 's')).toMatch(/^[0-9a-f]{64}$/);
    expect(hashIdentifier('a@b.dk', 's')).not.toContain('a@b.dk');
  });
});

describe('getClientIp', () => {
  it('uses first x-forwarded-for entry', () => {
    const h = new Headers({ 'x-forwarded-for': '9.9.9.9, 10.0.0.1' });
    expect(getClientIp(h)).toBe('9.9.9.9');
  });
  it('falls back to x-real-ip, then unknown', () => {
    expect(getClientIp(new Headers({ 'x-real-ip': '8.8.8.8' }))).toBe('8.8.8.8');
    expect(getClientIp(new Headers())).toBe('unknown');
  });
});

describe('claimFreeCheckSlot', () => {
  it('passes hashed identifiers, limits and cap to the RPC', async () => {
    const client = fakeClient({
      data: { allowed: true, reason: null, retry_after_seconds: 0, first_hit: false },
      error: null,
    });
    const res = await claimFreeCheckSlot(client, { ip: '1.2.3.4', email: 'a@b.dk' }, { dailyCap: 7, salt: 'x' });
    expect(res).toEqual({ allowed: true });
    const [fn, args] = client.rpc.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(fn).toBe('claim_free_check_slot');
    expect(args.p_daily_cap).toBe(7);
    expect(args.p_ip_max).toBe(FREE_CHECK_LIMITS.ipMax);
    expect(args.p_email_max).toBe(FREE_CHECK_LIMITS.emailMax);
    expect(args.p_ip_hash).toBe(hashIdentifier('1.2.3.4', 'x'));
    expect(JSON.stringify(args)).not.toContain('a@b.dk');
    expect(JSON.stringify(args)).not.toContain('1.2.3.4');
  });

  it('returns the daily cap rejection with first-hit flag', async () => {
    const client = fakeClient({
      data: { allowed: false, reason: 'daily_cap', retry_after_seconds: 1234, first_hit: true },
      error: null,
    });
    const res = await claimFreeCheckSlot(client, { ip: 'ip', email: 'e@x.dk' });
    expect(res).toEqual({ allowed: false, reason: 'daily_cap', retryAfterSeconds: 1234, firstHit: true });
  });

  it('maps ip and email limits', async () => {
    for (const reason of ['ip_limit', 'email_limit'] as const) {
      const client = fakeClient({
        data: { allowed: false, reason, retry_after_seconds: 30, first_hit: false },
        error: null,
      });
      const res = await claimFreeCheckSlot(client, { ip: 'ip', email: 'e@x.dk' });
      expect(res).toMatchObject({ allowed: false, reason });
    }
  });

  it('fails closed on RPC error, thrown error and malformed data', async () => {
    for (const c of [
      fakeClient({ data: null, error: { message: 'function does not exist' } }),
      fakeClient(new Error('network')),
      fakeClient({ data: { nonsense: true }, error: null }),
    ]) {
      const res = await claimFreeCheckSlot(c, { ip: 'ip', email: 'e@x.dk' });
      expect(res).toMatchObject({ allowed: false, reason: 'unavailable' });
    }
  });
});

describe('rejection messages', () => {
  it('uses friendly Danish text and correct status codes', () => {
    expect(slotRejectionMessage('daily_cap')).toContain('dagens grænse');
    expect(slotRejectionMessage('email_limit')).toContain('3 helbredstjek');
    expect(slotRejectionStatus('ip_limit')).toBe(429);
    expect(slotRejectionStatus('email_limit')).toBe(429);
    expect(slotRejectionStatus('daily_cap')).toBe(503);
    expect(slotRejectionStatus('unavailable')).toBe(503);
  });
});
