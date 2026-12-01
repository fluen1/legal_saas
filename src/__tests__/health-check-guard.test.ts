import { describe, it, expect } from 'vitest';
import { canRerun, canReturnProcessing, type ExistingCheck } from '@/lib/health-check-guard';

const row = (over: Partial<ExistingCheck> = {}): ExistingCheck => ({
  id: 'id-1',
  email: 'a@b.dk',
  user_id: null,
  status: 'completed',
  payment_status: 'free',
  ...over,
});

const ctx = (over: Partial<{ email: string; userId: string | null; sessionCheckId: string | null }> = {}) => ({
  email: 'a@b.dk',
  userId: null,
  sessionCheckId: 'id-1',
  ...over,
});

describe('canRerun', () => {
  it('allows an own, free, finished row', () => {
    expect(canRerun(row(), ctx())).toBe(true);
    expect(canRerun(row({ status: 'failed' }), ctx())).toBe(true);
  });
  it('matches e-mail case-insensitively', () => {
    expect(canRerun(row({ email: 'A@B.dk' }), ctx())).toBe(true);
  });
  it('rejects missing rows, other e-mail and foreign sessions', () => {
    expect(canRerun(null, ctx())).toBe(false);
    expect(canRerun(row({ email: 'x@y.dk' }), ctx())).toBe(false);
    expect(canRerun(row(), ctx({ sessionCheckId: null }))).toBe(false);
    expect(canRerun(row(), ctx({ sessionCheckId: 'other' }))).toBe(false);
  });
  it('rejects paid, pending, refunded and disputed rows', () => {
    for (const payment_status of ['paid', 'pending', 'refunded', 'disputed']) {
      expect(canRerun(row({ payment_status }), ctx())).toBe(false);
    }
  });
  it('rejects rows that are processing', () => {
    expect(canRerun(row({ status: 'processing' }), ctx())).toBe(false);
  });
  it('requires the same user for rows owned by a user', () => {
    expect(canRerun(row({ user_id: 'u1' }), ctx({ userId: 'u1', sessionCheckId: null }))).toBe(true);
    expect(canRerun(row({ user_id: 'u1' }), ctx({ userId: 'u2' }))).toBe(false);
    expect(canRerun(row({ user_id: 'u1' }), ctx({ userId: null }))).toBe(false);
  });
});

describe('canReturnProcessing', () => {
  it('returns only own processing rows', () => {
    expect(canReturnProcessing(row({ status: 'processing' }), ctx())).toBe(true);
    expect(canReturnProcessing(row({ status: 'completed' }), ctx())).toBe(false);
    expect(canReturnProcessing(row({ status: 'processing' }), ctx({ sessionCheckId: null }))).toBe(false);
  });
});
