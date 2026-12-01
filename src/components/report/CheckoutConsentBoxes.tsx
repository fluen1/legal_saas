'use client';

import { CONSENT_TEXTS, WAIVER_TEXT_PARTS } from '@/config/consent';

interface CheckoutConsentBoxesProps {
  b2b: boolean;
  waiver: boolean;
  onB2bChange: (value: boolean) => void;
  onWaiverChange: (value: boolean) => void;
}

/** De to obligatoriske afkrydsningsfelter, der skal være afkrydset før betaling. Ingen er forhåndsafkrydset. */
export function CheckoutConsentBoxes({ b2b, waiver, onB2bChange, onWaiverChange }: CheckoutConsentBoxesProps) {
  return (
    <div className="space-y-2 text-left">
      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-surface-border p-3 text-xs leading-relaxed text-text-secondary">
        <input
          type="checkbox"
          data-testid="consent-b2b"
          checked={b2b}
          onChange={(e) => onB2bChange(e.target.checked)}
          className="mt-0.5 size-4 shrink-0"
          required
        />
        <span>{CONSENT_TEXTS.b2b}</span>
      </label>
      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-surface-border p-3 text-xs leading-relaxed text-text-secondary">
        <input
          type="checkbox"
          data-testid="consent-waiver"
          checked={waiver}
          onChange={(e) => onWaiverChange(e.target.checked)}
          className="mt-0.5 size-4 shrink-0"
          required
        />
        <span>
          {WAIVER_TEXT_PARTS.beforeLink}
          <a href="/handelsbetingelser" target="_blank" rel="noopener noreferrer" className="underline hover:text-text-primary">
            {WAIVER_TEXT_PARTS.linkText}
          </a>
          {WAIVER_TEXT_PARTS.afterLink}
        </span>
      </label>
    </div>
  );
}
