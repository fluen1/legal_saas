import { describe, it, expect } from 'vitest';
import {
  anonymisedPatch,
  classifyHealthCheck,
  monthsAgo,
  selectByAction,
  type RetentionRow,
} from '@/lib/retention';

const now = new Date('2026-12-01T00:00:00Z');
const ago = (months: number, days = 0) => {
  const d = monthsAgo(now, months);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString();
};

const row = (over: Partial<RetentionRow> = {}): RetentionRow => ({
  id: 'r1',
  payment_status: 'free',
  status: 'completed',
  created_at: ago(1),
  anonymised_at: null,
  stripe_payment_intent_id: null,
  ...over,
});

describe('classifyHealthCheck: unpaid', () => {
  it('keeps recent free rows', () => {
    expect(classifyHealthCheck(row(), now)).toBe('keep');
  });
  it('deletes free rows older than 12 months', () => {
    expect(classifyHealthCheck(row({ created_at: ago(12, 1) }), now)).toBe('delete');
    expect(classifyHealthCheck(row({ created_at: ago(11) }), now)).toBe('keep');
  });
  it('deletes failed/draft rows after 30 days', () => {
    expect(classifyHealthCheck(row({ status: 'failed', created_at: ago(0, 31) }), now)).toBe('delete');
    expect(classifyHealthCheck(row({ status: 'failed', created_at: ago(0, 10) }), now)).toBe('keep');
  });
  it('deletes abandoned checkouts (pending, no payment id) after 12 months', () => {
    expect(classifyHealthCheck(row({ payment_status: 'pending', created_at: ago(13) }), now)).toBe('delete');
  });
});

describe('classifyHealthCheck: paid / bookkeeping', () => {
  it('keeps recent paid rows', () => {
    expect(classifyHealthCheck(row({ payment_status: 'paid', created_at: ago(6) }), now)).toBe('keep');
  });
  it('anonymises paid rows older than 12 months, never deletes them yet', () => {
    expect(classifyHealthCheck(row({ payment_status: 'paid', created_at: ago(13) }), now)).toBe('anonymise');
    expect(classifyHealthCheck(row({ payment_status: 'refunded', created_at: ago(24) }), now)).toBe('anonymise');
    expect(classifyHealthCheck(row({ payment_status: 'disputed', created_at: ago(24) }), now)).toBe('anonymise');
  });
  it('treats any row with a Stripe payment intent as transactional, even if status says free', () => {
    expect(
      classifyHealthCheck(row({ stripe_payment_intent_id: 'pi_1', created_at: ago(40) }), now)
    ).toBe('anonymise');
    expect(
      classifyHealthCheck(row({ stripe_payment_intent_id: 'pi_1', status: 'failed', created_at: ago(0, 40) }), now)
    ).toBe('keep');
  });
  it('keeps already anonymised rows for 5+ years, then deletes', () => {
    const base = { payment_status: 'paid', anonymised_at: ago(1) };
    expect(classifyHealthCheck(row({ ...base, created_at: ago(12 * 5) }), now)).toBe('keep');
    expect(classifyHealthCheck(row({ ...base, created_at: ago(12 * 6, 2) }), now)).toBe('delete');
  });
  it('keeps unknown payment statuses and invalid dates', () => {
    expect(classifyHealthCheck(row({ payment_status: 'mystery', created_at: ago(30) }), now)).toBe('keep');
    expect(classifyHealthCheck(row({ created_at: 'garbage' }), now)).toBe('keep');
  });
});

describe('selectByAction and anonymisedPatch', () => {
  it('selects ids per action', () => {
    const rows = [
      row({ id: 'del', created_at: ago(14) }),
      row({ id: 'anon', payment_status: 'paid', created_at: ago(14) }),
      row({ id: 'keep' }),
    ];
    expect(selectByAction(rows, now, 'delete')).toEqual(['del']);
    expect(selectByAction(rows, now, 'anonymise')).toEqual(['anon']);
  });
  it('anonymises personal data but never touches payment fields', () => {
    const patch = anonymisedPatch('abc', now);
    expect(patch.email).toBe('anonymiseret-abc@anonymiseret.invalid');
    expect(patch.answers).toEqual({});
    expect(patch.report).toBeNull();
    expect(patch.user_id).toBeNull();
    expect(patch.anonymised_at).toBe(now.toISOString());
    for (const kept of ['payment_status', 'tier', 'stripe_payment_intent_id', 'stripe_checkout_session_id', 'created_at', 'completed_at']) {
      expect(Object.keys(patch)).not.toContain(kept);
    }
  });
});
