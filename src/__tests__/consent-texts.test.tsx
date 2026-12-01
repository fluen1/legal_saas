import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CheckoutConsentBoxes } from '@/components/report/CheckoutConsentBoxes';
import { CONSENT_TEXTS } from '@/config/consent';

function visibleText(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"');
}

const noop = () => {};

describe('checkout consent boxes', () => {
  it('renders exactly the versioned consent texts (no drift between UI and CONSENT_TEXTS)', () => {
    const text = visibleText(
      renderToStaticMarkup(
        <CheckoutConsentBoxes b2b={false} waiver={false} onB2bChange={noop} onWaiverChange={noop} />
      )
    );
    expect(text).toContain(CONSENT_TEXTS.b2b);
    expect(text).toContain(CONSENT_TEXTS.waiver);
  });

  it('links the terms inside the waiver text', () => {
    const html = renderToStaticMarkup(
      <CheckoutConsentBoxes b2b={false} waiver={false} onB2bChange={noop} onWaiverChange={noop} />
    );
    expect(html).toContain('href="/handelsbetingelser"');
  });
});
