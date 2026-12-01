import { describe, it, expect } from 'vitest';
import { consentUpdate, parseConsent } from '@/lib/consent';
import { diffLawVersion } from '@/lib/laws/check-laws';
import { resetAlertThrottle, shouldAlert } from '@/lib/alert-throttle';

describe('parseConsent', () => {
  it('reads accepted/rejected from a cookie string', () => {
    expect(parseConsent('a=1; cookie_consent=accepted; b=2')).toBe('accepted');
    expect(parseConsent('cookie_consent=rejected')).toBe('rejected');
  });
  it('returns null for missing or unknown values', () => {
    expect(parseConsent('')).toBeNull();
    expect(parseConsent('cookie_consent=maybe')).toBeNull();
    expect(parseConsent('other_cookie_consent=accepted')).toBeNull();
  });
});

describe('consentUpdate', () => {
  it('only touches analytics_storage; ad_* is never granted', () => {
    expect(consentUpdate('accepted')).toEqual({ analytics_storage: 'granted' });
    expect(consentUpdate('rejected')).toEqual({ analytics_storage: 'denied' });
    expect(Object.keys(consentUpdate('accepted'))).not.toContain('ad_storage');
  });
});

describe('diffLawVersion', () => {
  const latest = { year: 2024, number: 100, title: 'Lov' };
  it('returns null when unchanged', () => {
    expect(diffLawVersion('x', { year: 2024, number: 100 }, latest)).toBeNull();
  });
  it('reports new versions and unknown laws', () => {
    expect(diffLawVersion('x', { year: 2023, number: 5 }, latest)).toMatchObject({
      id: 'x',
      current: { year: 2023, number: 5 },
      latest: { year: 2024, number: 100 },
    });
    expect(diffLawVersion('x', undefined, latest)?.current).toBeNull();
  });
});

describe('alert throttle', () => {
  it('dedupes identical messages and caps volume', () => {
    resetAlertThrottle(1_000);
    expect(shouldAlert('a', 1_000)).toBe(true);
    expect(shouldAlert('a', 2_000)).toBe(false);
    for (let i = 0; i < 9; i++) expect(shouldAlert(`m${i}`, 3_000)).toBe(true);
    expect(shouldAlert('another', 4_000)).toBe(false);
    // nyt vindue efter 10 min
    expect(shouldAlert('another', 1_000 + 11 * 60_000)).toBe(true);
  });
});
