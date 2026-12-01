import { NextRequest, NextResponse, after } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { callClaude } from '@/lib/ai/claude';
import {
  buildHealthCheckSystemPrompt,
  buildHealthCheckUserPrompt,
} from '@/lib/ai/prompts/health-check';
import { HealthCheckOutputSchema } from '@/lib/ai/schemas/health-check-output';
import { mapAIOutputToReport, validateEmail, isReservedTestEmail } from '@/lib/utils/helpers';
import { parseClaudeJSON } from '@/lib/ai/json-extraction';
import { sendWelcomeReportEmail } from '@/lib/email/resend';
import { sendAdminAlert } from '@/lib/email/admin-alert';
import { runHealthCheckPipeline } from '@/lib/ai/pipeline';
import { mapVerifiedReportToHealthCheck, mapSpecialistToReportArea } from '@/lib/ai/map-verified-to-report';
import { WizardAnswers } from '@/types/wizard';
import type { HealthCheckReport, ReportArea } from '@/types/report';
import { WizardAnswersSchema } from '@/lib/validation/wizard-answers';
import {
  claimFreeCheckSlot,
  getClientIp,
  slotRejectionMessage,
  slotRejectionStatus,
} from '@/lib/free-check-limit';
import {
  SESSION_COOKIE,
  SESSION_COOKIE_MAX_AGE_SECONDS,
  canRerun,
  canReturnProcessing,
  type ExistingCheck,
} from '@/lib/health-check-guard';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';

const log = createLogger('Health Check');
const USE_MULTI_AGENT = process.env.USE_MULTI_AGENT_PIPELINE === 'true';

/** Strip detailed data from a ReportArea for free-tier.
 *  Expose: name, score, issue titles + severity + teaser.
 *  Strip: description, lawReferences, action, confidence, area status. */
function stripAreaForPaywall(area: ReportArea): Record<string, unknown> {
  return {
    name: area.name,
    score: area.score,
    issueCount: area.issues.length,
    issueSeverities: {
      critical: area.issues.filter((i) => i.risk === 'critical').length,
      important: area.issues.filter((i) => i.risk === 'important').length,
      recommended: area.issues.filter((i) => i.risk === 'recommended').length,
    },
    issues: area.issues.map((i) => ({
      title: i.title,
      risk: i.risk,
      teaser: i.teaser ?? '',
    })),
  };
}

interface HealthCheckRequestBody {
  answers: WizardAnswers;
  email: string;
  tier: 'free' | 'full';
  healthCheckId?: string;
  consentedAt?: string;
}

/**
 * Runs the full analysis pipeline in the background (called via after()).
 * Updates Supabase with progress and final report.
 */
/** Helper: update Supabase with error checking */
async function updateHealthCheck(
  supabase: ReturnType<typeof createAdminClient>,
  checkId: string,
  data: Record<string, unknown>
) {
  const { error } = await supabase
    .from('health_checks')
    .update(data)
    .eq('id', checkId);
  if (error) {
    log.error(`Supabase update failed for ${checkId}:`, error);
  }
  return error;
}

/**
 * Marker en analyse som failed og sender altid en admin-alarm med id'et.
 * Er rækken betalt (eller i betaling), flages det tydeligt, så ejeren kan refundere
 * manuelt (se docs/runbook.md, "Pipeline fejler for en betalende kunde").
 */
async function markFailed(
  supabase: ReturnType<typeof createAdminClient>,
  checkId: string,
  reason: string,
  ctx: { email?: string; tier?: string } = {}
) {
  log.error(`Marking ${checkId} as failed: ${reason}`);
  await updateHealthCheck(supabase, checkId, {
    status: 'failed',
    analysis_status: 'error',
    analysis_step: reason,
  });

  let paymentStatus = 'ukendt';
  try {
    const { data } = await supabase
      .from('health_checks')
      .select('payment_status')
      .eq('id', checkId)
      .single();
    if (data?.payment_status) paymentStatus = data.payment_status as string;
  } catch {
    // alarmen sendes uanset
  }

  const paying = paymentStatus === 'paid' || paymentStatus === 'pending';
  const isTimeout = reason.includes('timeout') || reason.includes('270s');
  const subject = paying
    ? `BETALENDE KUNDE: analyse fejlede (${checkId})`
    : isTimeout
      ? 'Pipeline timeout'
      : 'Pipeline fejl';
  await sendAdminAlert(
    subject,
    `Health check: ${checkId}\nEmail: ${ctx.email ?? 'ukendt'}\nTier: ${ctx.tier ?? 'ukendt'}\nBetaling: ${paymentStatus}\nFejl: ${reason}` +
      (paying
        ? '\n\nKunden har betalt eller er i betaling: refundér manuelt i Stripe (docs/runbook.md).'
        : '')
  ).catch(() => {});
}

async function runPipelineBackground(
  checkId: string,
  answers: WizardAnswers,
  email: string,
  tier: string
) {
  const supabase = createAdminClient();

  try {
    let report: HealthCheckReport;
    let pipelineMetrics: unknown = null;

    if (USE_MULTI_AGENT) {
      // Planens loft for denne rute er 300s (vercel.json: maxDuration). Denne
      // promise-race kan derfor aldrig nå en højere værdi — og en env-værdi over
      // loftet rammer også den indre deadline i pipeline.ts. Clamp til 270s, så
      // både soft deadline, delresultater og admin-alarm kan nå at køre.
      const PIPELINE_TIMEOUT_MS = Math.min(
        parseInt(process.env.PIPELINE_TIMEOUT_MS ?? '270000', 10),
        270_000
      );
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`Pipeline timeout: analysen tog for lang tid (${Math.round(PIPELINE_TIMEOUT_MS / 1000)}s)`)), PIPELINE_TIMEOUT_MS)
      );

      const verified = await Promise.race([
        runHealthCheckPipeline(answers, email, async (status, step, partialData) => {
          // Don't overwrite analysis_status with specialist_done_* (not in STEPS map)
          if (!status.startsWith('specialist_done_')) {
            await updateHealthCheck(supabase, checkId, {
              analysis_status: status,
              analysis_step: step,
            });
          }

          if (partialData?.area) {
            const mapped = mapSpecialistToReportArea(partialData.area);
            // Always strip partial results — full data is only in the final report (paywalled separately)
            const stripped = stripAreaForPaywall(mapped);
            const { data: current } = await supabase
              .from('health_checks')
              .select('partial_results')
              .eq('id', checkId)
              .single();

            const existing = (current?.partial_results as Record<string, unknown>) ?? { completedAreas: [], areas: [] };
            const completedAreas = (existing.completedAreas as string[]) ?? [];
            const areas = (existing.areas as unknown[]) ?? [];
            completedAreas.push(partialData.area.area);
            areas.push(stripped);

            await updateHealthCheck(supabase, checkId, {
              partial_results: {
                completedAreas,
                areas,
                updatedAt: new Date().toISOString(),
              },
            });
          }
        }),
        timeoutPromise,
      ]);

      // Check verifier quality — if qualityScore is 0 or report has no areas, mark as unverified
      if (verified.qualityScore === 0 || !Array.isArray(verified.report?.areas) || verified.report.areas.length === 0) {
        log.warn(`Low quality report for ${checkId}: qualityScore=${verified.qualityScore}`);
      }

      report = mapVerifiedReportToHealthCheck(verified);
      // Extract pipeline metrics for separate JSONB column
      pipelineMetrics = (verified as unknown as Record<string, unknown>)._metrics ?? null;
    } else {
      await updateHealthCheck(supabase, checkId, {
        analysis_status: 'analyzing',
        analysis_step: 'Analyserer...',
      });

      const systemPrompt = buildHealthCheckSystemPrompt();
      const userPrompt = buildHealthCheckUserPrompt(answers);
      const rawResponse = await callClaude({ systemPrompt, userPrompt, maxTokens: 16384 });

      let jsonData: unknown;
      try {
        jsonData = await parseClaudeJSON(rawResponse);
      } catch (parseError) {
        log.error('JSON parse failed:', parseError);
        await markFailed(supabase, checkId, 'JSON-parsing af AI-svar fejlede', { email, tier });
        return;
      }

      const parsed = HealthCheckOutputSchema.safeParse(jsonData);
      if (!parsed.success) {
        log.error('AI output validation failed:', parsed.error.format());
        await markFailed(supabase, checkId, 'AI-output matchede ikke forventet format', { email, tier });
        return;
      }

      report = mapAIOutputToReport(parsed.data);
    }

    const updateErr = await updateHealthCheck(supabase, checkId, {
      report: report as unknown as Record<string, unknown>,
      overall_score: report.overallScore,
      status: 'completed',
      completed_at: new Date().toISOString(),
      analysis_status: 'complete',
      analysis_step: null,
    });

    // Save pipeline metrics separately (non-blocking — column may not exist yet)
    if (pipelineMetrics) {
      updateHealthCheck(supabase, checkId, {
        pipeline_metrics: pipelineMetrics,
      }).catch(() => {});
    }

    if (updateErr) {
      log.error(`CRITICAL: Report generated but could not save for ${checkId}`);
      await markFailed(supabase, checkId, 'Rapporten blev genereret, men kunne ikke gemmes', { email, tier });
      return;
    }

    const totalIssues = report.areas.reduce((sum, a) => sum + a.issues.length, 0);

    const contactName = typeof answers.contact_name === 'string' ? answers.contact_name.trim() || null : null;

    if (tier === 'free') {
      sendWelcomeReportEmail({
        to: email,
        reportId: checkId,
        score: report.overallScore,
        issueCount: totalIssues,
        name: contactName ?? undefined,
      }).catch((err) =>
        log.error('Velkomst-email fejlede:', err)
      );

      // Start nurture sequence for free users
      supabase
        .from('nurture_emails')
        .insert({
          health_check_id: checkId,
          email,
          name: contactName || null,
          sequence_step: 0,
          score_level: report.overallScore,
          issue_count: totalIssues,
          next_send_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
        })
        .then(({ error: nurtureErr }) => {
          if (nurtureErr) log.error('Nurture insert failed:', nurtureErr);
          else log.info(`Nurture sequence started for ${email}`);
        });
    }
  } catch (error) {
    log.error('Pipeline failed:', error);
    const reason = error instanceof Error ? error.message : 'Ukendt fejl i pipeline';
    await markFailed(supabase, checkId, reason, { email, tier });
  }
}

/** Binder rækken til denne browser (httpOnly), så kun den kan genbruge id'et. */
function withSessionCookie(response: NextResponse, checkId: string) {
  response.cookies.set(SESSION_COOKIE, checkId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/health-check',
    maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
  });
  return response;
}

export async function POST(request: NextRequest) {
  try {
    const body: HealthCheckRequestBody = await request.json();
    const { answers, email, tier, healthCheckId, consentedAt } = body;

    if (!answers || !email) {
      return NextResponse.json({ error: 'Svar og email er påkrævet' }, { status: 400 });
    }

    if (!validateEmail(email)) {
      return NextResponse.json({ error: 'Ugyldig email-adresse' }, { status: 400 });
    }

    // Reserved test address: answered without side effects (no row, no AI analysis, no mail).
    if (isReservedTestEmail(email)) {
      return NextResponse.json({ test: true, note: 'Testadresse: intet gemt, ingen analyse, ingen mail.' });
    }

    // Server-side validation of wizard answers
    const validated = WizardAnswersSchema.safeParse(answers);
    if (!validated.success) {
      const issues = validated.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
      log.warn('Invalid wizard answers:', issues);
      return NextResponse.json(
        { error: 'Ugyldige svar', details: issues },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    // Try to get authenticated user_id (optional — wizard works without login)
    let userId: string | null = null;
    try {
      const userSupabase = await createServerSupabaseClient();
      const { data: { user } } = await userSupabase.auth.getUser();
      if (user) userId = user.id;
    } catch {
      // Not logged in — that's fine
    }

    // Hvilken række har DENNE browser selv oprettet? (httpOnly-cookie sat af serveren)
    const sessionCheckId = request.cookies.get(SESSION_COOKIE)?.value ?? null;
    const requester = { email, userId, sessionCheckId };

    // Idempotens (koster ingen pipeline-kørsel): er der allerede en igangværende analyse
    // (< 5 min) for denne e-mail, som tilhører denne bruger/session, så returnér den.
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const { data: processingRows } = await supabase
      .from('health_checks')
      .select('id, email, user_id, status, payment_status')
      .eq('email', email)
      .eq('status', 'processing')
      .gte('created_at', fiveMinAgo)
      .order('created_at', { ascending: false })
      .limit(5);

    const inFlight = ((processingRows ?? []) as ExistingCheck[]).find((r) =>
      canReturnProcessing(r, requester)
    );
    if (inFlight) {
      log.info(`Returning existing processing health check ${inFlight.id}`);
      return withSessionCookie(NextResponse.json({ healthCheckId: inFlight.id }), inFlight.id);
    }

    // En klient-leveret healthCheckId må kun genbruges, hvis den tilhører samme
    // e-mail og bruger/session og hverken er betalt eller under analyse. Ellers oprettes en ny række.
    let checkId: string | undefined;
    // Rækkens tilstand før genkørsel, så den kan sættes tilbage, hvis pladsen afvises.
    let previousState: Record<string, unknown> | null = null;
    if (healthCheckId) {
      const { data: candidate } = await supabase
        .from('health_checks')
        .select('id, email, user_id, status, payment_status, answers, analysis_status, analysis_step')
        .eq('id', healthCheckId)
        .maybeSingle();
      if (canRerun(candidate as ExistingCheck | null, requester)) {
        checkId = healthCheckId;
        const c = candidate as unknown as Record<string, unknown>;
        previousState = {
          answers: c.answers,
          status: c.status,
          analysis_status: c.analysis_status,
          analysis_step: c.analysis_step,
        };
      } else {
        log.warn(`Afviste genbrug af healthCheckId ${healthCheckId}; opretter ny række`);
      }
    }

    if (!checkId) {
      const { data: inserted, error: insertError } = await supabase
        .from('health_checks')
        .insert({
          email,
          answers: answers as Record<string, unknown>,
          status: 'processing' as const,
          payment_status: 'free' as const,
          tier,
          ...(userId && { user_id: userId }),
          ...(consentedAt && { consented_at: consentedAt }),
        })
        .select('id')
        .single();

      if (insertError || !inserted) {
        log.error('Supabase insert error:', insertError);
        return NextResponse.json({ error: 'Kunne ikke gemme data' }, { status: 500 });
      }
      checkId = inserted.id;
    } else {
      // Genkørsel af en gratis, ikke-igangværende række. Betingelserne gentages i UPDATE'en,
      // så en samtidig betaling eller analyse ikke kan overskrives (race).
      const { data: rerun } = await supabase
        .from('health_checks')
        .update({
          answers: answers as Record<string, unknown>,
          status: 'processing' as const,
          analysis_status: 'pending',
          analysis_step: null,
        })
        .eq('id', checkId)
        .eq('payment_status', 'free')
        .neq('status', 'processing')
        .select('id');
      if (!rerun || rerun.length === 0) {
        return NextResponse.json(
          { error: 'Helbredstjekket kunne ikke startes igen. Prøv igen.' },
          { status: 409 }
        );
      }
    }

    // Vedvarende rate limit + globalt dagligt loft (fail closed). Pladsen reserveres FØRST nu,
    // lige før pipelinen starter, så en 409 eller en fejlet insert ikke æder brugerens
    // e-mail-/IP-kvote eller det globale loft. Afvises pladsen, rulles rækken tilbage.
    const slot = await claimFreeCheckSlot(supabase, { ip: getClientIp(request.headers), email });
    if (!slot.allowed) {
      if (previousState) {
        await supabase
          .from('health_checks')
          .update(previousState)
          .eq('id', checkId!)
          .eq('status', 'processing');
      } else {
        await supabase.from('health_checks').delete().eq('id', checkId!).eq('status', 'processing');
      }
      if (slot.reason === 'daily_cap' && slot.firstHit) {
        sendAdminAlert(
          'Dagligt loft for gratis helbredstjek nået',
          `Loftet (FREE_CHECKS_DAILY_CAP) er nået. Nye gratis helbredstjek afvises, indtil det glidende 24-timersvindue frigiver pladser.
Tjek om trafikken er ægte eller misbrug (Vercel logs), og hæv evt. loftet i Vercel env.`
        ).catch(() => {});
      }
      if (slot.reason === 'unavailable') {
        log.error('Rate limit utilgængelig (migration 014 mangler, eller RATE_LIMIT_SALT mangler i produktion). Afviser (fail closed).');
      }
      return NextResponse.json(
        { error: slotRejectionMessage(slot.reason), reason: slot.reason },
        {
          status: slotRejectionStatus(slot.reason),
          headers: { 'Retry-After': String(slot.retryAfterSeconds) },
        }
      );
    }

    // Run pipeline in background — response returns immediately
    after(() => runPipelineBackground(checkId!, answers, email, tier));

    return withSessionCookie(NextResponse.json({ healthCheckId: checkId }), checkId!);
  } catch (error) {
    log.error('API error:', error);
    return NextResponse.json(
      { error: 'Der opstod en fejl. Prøv venligst igen.' },
      { status: 500 }
    );
  }
}