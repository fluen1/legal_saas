import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/email/admin-alert', () => ({ sendAdminAlert: vi.fn(async () => {}) }));

import { sendAdminAlert } from '@/lib/email/admin-alert';
import {
  STUCK_AFTER_MS,
  isPayingRow,
  isStuck,
  selectStuckRows,
  sweepStuckHealthChecks,
  type ProcessingRow,
} from '@/lib/health-check-sweeper';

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

describe('isStuck / selectStuckRows', () => {
  it('threshold is 10 minutes', () => {
    expect(STUCK_AFTER_MS).toBe(600_000);
  });
  it('selects processing rows idle for more than 10 minutes', () => {
    const rows = [
      row({ id: 'old', updated_at: minutesAgo(11) }),
      row({ id: 'fresh', updated_at: minutesAgo(9) }),
      row({ id: 'done', status: 'completed', updated_at: minutesAgo(120) }),
      row({ id: 'bad-date', updated_at: 'not-a-date' }),
    ];
    expect(selectStuckRows(rows, now).map((r) => r.id)).toEqual(['old']);
    expect(isStuck(rows[1], now)).toBe(false);
  });
  it('flags paying rows', () => {
    expect(isPayingRow({ payment_status: 'paid' })).toBe(true);
    expect(isPayingRow({ payment_status: 'pending' })).toBe(true);
    expect(isPayingRow({ payment_status: 'free' })).toBe(false);
  });
});

function fakeDb(rows: ProcessingRow[]) {
  const updates: string[] = [];
  const db = {
    from() {
      return {
        select() {
          return {
            eq() {
              return { lt: () => ({ limit: async () => ({ data: rows, error: null }) }) };
            },
          };
        },
        update() {
          return {
            eq(_c: string, id: string) {
              return {
                eq: () => ({
                  select: async () => {
                    updates.push(id);
                    return { data: [{ id }], error: null };
                  },
                }),
              };
            },
          };
        },
      };
    },
  };
  return { db, updates };
}

describe('sweepStuckHealthChecks', () => {
  it('marks stuck rows failed and alerts with paying customers flagged', async () => {
    vi.mocked(sendAdminAlert).mockClear();
    const { db, updates } = fakeDb([
      row({ id: 'a', payment_status: 'paid' }),
      row({ id: 'b' }),
    ]);
    const res = await sweepStuckHealthChecks(db, now);
    expect(res).toEqual({ swept: 2, ids: ['a', 'b'], paying: ['a'] });
    expect(updates).toEqual(['a', 'b']);
    expect(sendAdminAlert).toHaveBeenCalledTimes(1);
    const [subject, body] = vi.mocked(sendAdminAlert).mock.calls[0];
    expect(subject).toContain('BETALENDE KUNDE');
    expect(body).toContain('a');
  });
  it('does nothing and sends no alert when nothing is stuck', async () => {
    vi.mocked(sendAdminAlert).mockClear();
    const { db, updates } = fakeDb([row({ updated_at: minutesAgo(1) })]);
    const res = await sweepStuckHealthChecks(db, now);
    expect(res.swept).toBe(0);
    expect(updates).toEqual([]);
    expect(sendAdminAlert).not.toHaveBeenCalled();
  });
});
