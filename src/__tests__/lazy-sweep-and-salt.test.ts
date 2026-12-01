import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/email/admin-alert', () => ({ sendAdminAlert: vi.fn(async () => {}) }));

import { sendAdminAlert } from '@/lib/email/admin-alert';
import { sweepIfStuck, type ProcessingRow } from '@/lib/health-check-sweeper';
import { claimFreeCheckSlot, hashIdentifier, isSaltMissing } from '@/lib/free-check-limit';

const now = new Date('2026-12-01T12:00:00Z');
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();
const row = (over: Partial<ProcessingRow> = {}): ProcessingRow => ({
  id: 'r1',
  email: 'a@b.dk',
  payment_status: 'free',
  status: 'processing',
  updated_at: minutesAgo(30),
  ...over,
});

function fakeSupabase(updatedRows: unknown[], error: unknown = null) {
  const calls: Record<string, unknown>[] = [];
  const chain = {
    update: (v: Record<string, unknown>) => {
      calls.push(v);
      return chain;
    },
    eq: () => chain,
    select: async () => ({ data: updatedRows, error }),
  };
  return { client: { from: () => chain }, calls };
}

describe('sweepIfStuck (doven sweep ved statuspolling)', () => {
  beforeEach(() => vi.mocked(sendAdminAlert).mockClear());

  it('does nothing for fresh rows', async () => {
    const { client, calls } = fakeSupabase([{ id: 'r1' }]);
    expect(await sweepIfStuck(client, row({ updated_at: minutesAgo(3) }), now)).toBe(false);
    expect(calls).toHaveLength(0);
    expect(sendAdminAlert).not.toHaveBeenCalled();
  });

  it('does nothing for rows that are not processing', async () => {
    const { client } = fakeSupabase([{ id: 'r1' }]);
    expect(await sweepIfStuck(client, row({ status: 'completed' }), now)).toBe(false);
  });

  it('marks a stuck row failed and sends one alert', async () => {
    const { client, calls } = fakeSupabase([{ id: 'r1' }]);
    expect(await sweepIfStuck(client, row(), now)).toBe(true);
    expect(calls[0]).toMatchObject({ status: 'failed', analysis_status: 'error' });
    expect(sendAdminAlert).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendAdminAlert).mock.calls[0][0]).toContain('hang fast');
  });

  it('flags paying customers in the alert subject', async () => {
    const { client } = fakeSupabase([{ id: 'r1' }]);
    await sweepIfStuck(client, row({ payment_status: 'paid' }), now);
    expect(vi.mocked(sendAdminAlert).mock.calls[0][0]).toContain('BETALENDE KUNDE');
  });

  it('sends no alert when another request already swept the row', async () => {
    const { client } = fakeSupabase([]);
    expect(await sweepIfStuck(client, row(), now)).toBe(false);
    expect(sendAdminAlert).not.toHaveBeenCalled();
  });

  it('returns false on database error without alerting', async () => {
    const { client } = fakeSupabase([], { message: 'boom' });
    expect(await sweepIfStuck(client, row(), now)).toBe(false);
    expect(sendAdminAlert).not.toHaveBeenCalled();
  });
});

describe('RATE_LIMIT_SALT', () => {
  it('is required in production (min 16 chars), optional elsewhere', () => {
    expect(isSaltMissing(undefined, 'production')).toBe(true);
    expect(isSaltMissing('', 'production')).toBe(true);
    expect(isSaltMissing('short', 'production')).toBe(true);
    expect(isSaltMissing('0123456789abcdef', 'production')).toBe(false);
    expect(isSaltMissing(undefined, 'development')).toBe(false);
    expect(isSaltMissing(undefined, 'test')).toBe(false);
  });

  it('claimFreeCheckSlot fails closed in production without a salt and never calls the database', async () => {
    const rpc = vi.fn();
    const res = await claimFreeCheckSlot({ rpc }, { ip: '1.2.3.4', email: 'a@b.dk' }, { salt: '', nodeEnv: 'production' });
    expect(res).toMatchObject({ allowed: false, reason: 'unavailable' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('uses HMAC: output depends on the key and is not a plain SHA-256 of the value', async () => {
    const { createHash } = await import('node:crypto');
    const plain = createHash('sha256').update(':1.2.3.4').digest('hex');
    expect(hashIdentifier('1.2.3.4', '')).not.toBe(plain);
    expect(hashIdentifier('1.2.3.4', 'k1')).not.toBe(hashIdentifier('1.2.3.4', 'k2'));
  });
});
