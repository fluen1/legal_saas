import { describe, it, expect } from 'vitest';
import { isAuthorizedCronRequest, safeEqual } from '@/lib/auth/cron-auth';

const env = { CRON_SECRET: 'cron-secret-123', ADMIN_SECRET: 'admin-secret-456' };

function headers(h: Record<string, string>) {
  return new Headers(h);
}

describe('safeEqual', () => {
  it('compares equal and unequal strings, regardless of length', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
    expect(safeEqual('', 'x')).toBe(false);
  });
});

describe('isAuthorizedCronRequest', () => {
  it('accepts Bearer CRON_SECRET', () => {
    expect(isAuthorizedCronRequest(headers({ authorization: 'Bearer cron-secret-123' }), env)).toBe(true);
  });
  it('accepts Bearer ADMIN_SECRET and x-admin-secret header', () => {
    expect(isAuthorizedCronRequest(headers({ authorization: 'Bearer admin-secret-456' }), env)).toBe(true);
    expect(isAuthorizedCronRequest(headers({ 'x-admin-secret': 'admin-secret-456' }), env)).toBe(true);
  });
  it('rejects wrong or missing credentials', () => {
    expect(isAuthorizedCronRequest(headers({}), env)).toBe(false);
    expect(isAuthorizedCronRequest(headers({ authorization: 'Bearer nope' }), env)).toBe(false);
    expect(isAuthorizedCronRequest(headers({ authorization: 'cron-secret-123' }), env)).toBe(false);
    expect(isAuthorizedCronRequest(headers({ 'x-admin-secret': 'cron-secret-123' }), env)).toBe(false);
  });
  it('never matches when secrets are unset (empty bearer must not pass)', () => {
    expect(isAuthorizedCronRequest(headers({ authorization: 'Bearer ' }), {})).toBe(false);
    expect(isAuthorizedCronRequest(headers({ authorization: 'Bearer undefined' }), {})).toBe(false);
    expect(isAuthorizedCronRequest(headers({ 'x-admin-secret': '' }), { ADMIN_SECRET: '' })).toBe(false);
  });
  it('does not read query-string secrets (only headers are inspected)', () => {
    // Helperen tager kun headers; ?secret= kan derfor aldrig give adgang.
    expect(isAuthorizedCronRequest(headers({}), env)).toBe(false);
  });
});
