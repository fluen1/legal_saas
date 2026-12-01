import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { createAdminClient } from '@/lib/supabase/admin';
import { buildEjeraftale } from '@/lib/documents/ejeraftale';
import { validateEmail, isReservedTestEmail } from '@/lib/utils/helpers';
import { rateLimit } from '@/lib/rate-limit';
import { EMAILS } from '@/config/constants';
import { buildUnsubscribeUrl } from '@/lib/email/unsubscribe';
import { marketingConsentEvidence } from '@/lib/consent-evidence';
import { createLogger, requireEnv } from '@/lib/logger';

const log = createLogger('Lead Magnet');

export async function POST(request: NextRequest) {
  try {
    const limited = rateLimit(request, { maxRequests: 5, windowMs: 60_000, prefix: 'lm-ejer' });
    if (limited) return limited;

    const { email, name, consentedAt, marketingConsent } = await request.json();
    const marketingConsentAt = marketingConsent === true ? new Date().toISOString() : null;

    if (!email || !validateEmail(email)) {
      return NextResponse.json({ error: 'Ugyldig email-adresse' }, { status: 400 });
    }

    // Reserved test address: answered without side effects (no row, no AI analysis, no mail).
    if (isReservedTestEmail(email)) {
      return NextResponse.json({ test: true, note: 'Testadresse: intet gemt, ingen analyse, ingen mail.' });
    }

    const supabase = createAdminClient();

    await supabase.from('lead_magnets').insert({
      email,
      name: name || null,
      resource: 'ejeraftale-skabelon',
      ...(consentedAt && { consented_at: consentedAt }),
      ...(marketingConsentAt && { consented_marketing_at: marketingConsentAt, ...marketingConsentEvidence(request) }),
    });

    const docxBuffer = await buildEjeraftale();

    const resend = new Resend(requireEnv('RESEND_API_KEY'));
    const unsubUrl = buildUnsubscribeUrl(email);
    const { error: sendError } = await resend.emails.send({
      from: EMAILS.from,
      replyTo: EMAILS.contact,
      to: email,
      subject: 'Din Ejeraftale Skabelon — Retsklar',
      headers: {
        'List-Unsubscribe': `<${unsubUrl}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      html: `
        <div style="max-width:600px;margin:0 auto;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
          <div style="background-color:#1E3A5F;padding:24px 32px;text-align:center">
            <h1 style="color:#fff;font-size:24px;margin:0">Retsklar</h1>
          </div>
          <div style="padding:32px">
            <h2 style="color:#1E3A5F;font-size:20px">Her er din Ejeraftale Skabelon</h2>
            <p style="font-size:16px;line-height:1.6;color:#374151">
              ${name ? `Hej ${name},` : 'Hej,'}<br><br>
              Tak fordi du downloadede vores ejeraftale-skabelon. Du finder den vedhæftet som DOCX-fil.
            </p>
            <p style="font-size:16px;line-height:1.6;color:#374151">
              Skabelonen indeholder de vigtigste klausuler og er klar til tilpasning i Word eller
              Google Docs. Vi anbefaler, at du gennemgår den med en advokat.
            </p>
            <p style="font-size:16px;line-height:1.6;color:#374151">
              <strong>Vil du vide mere om, hvad din virksomhed mangler?</strong><br>
              Tag et gratis juridisk helbredstjek på
              <a href="https://www.retsklar.dk/helbredstjek" style="color:#2563eb">retsklar.dk</a>.
            </p>
            <p style="font-size:14px;color:#6b7280;margin-top:24px">
              Med venlig hilsen,<br>Retsklar
            </p>
          </div>
          <div style="padding:24px 32px;text-align:center;background-color:#f9fafb">
            <p style="font-size:13px;color:#9ca3af;margin:0">&copy; ${new Date().getFullYear()} Retsklar.dk</p>
          </div>
        </div>
      `,
      attachments: [
        {
          filename: 'Ejeraftale-Skabelon-Retsklar.docx',
          content: docxBuffer.toString('base64'),
        },
      ],
    });

    if (sendError) {
      log.error('Email send failed:', sendError);
      return NextResponse.json({ error: 'Kunne ikke sende email' }, { status: 500 });
    }

    // Start nurture sequence
    // Nurture-sekvens kun med separat, aktivt markedsføringssamtykke (markedsføringsloven §10)
    if (marketingConsentAt) {
      await supabase.from('nurture_emails').insert({
        email,
        sequence_step: 0,
        consented_marketing_at: marketingConsentAt,
        ...marketingConsentEvidence(request),
        next_send_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    log.error('Error:', error);
    return NextResponse.json({ error: 'Der opstod en fejl' }, { status: 500 });
  }
}
