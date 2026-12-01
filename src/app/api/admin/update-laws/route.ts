/**
 * GET/POST /api/admin/update-laws
 * Månedligt Vercel-cron-job (Authorization: Bearer <CRON_SECRET>) eller manuel kørsel
 * med ADMIN_SECRET i header (Authorization: Bearer ... eller x-admin-secret).
 *
 * RAPPORT-ONLY: henter nyeste lovversioner fra retsinformation.dk, sammenligner med
 * den medfølgende metadata og sender admin-alarm ved ændringer. Skriver intet til
 * filsystemet (read-only på Vercel). Opdatering sker lokalt med scripts/fetch-laws.ts.
 */

import { NextResponse } from 'next/server';
import { isAuthorizedCronRequest, unauthorizedResponse } from '@/lib/auth/cron-auth';
import { checkLawUpdates, formatLawReport } from '@/lib/laws/check-laws';
import { sendAdminAlert } from '@/lib/email/admin-alert';
import { createLogger } from '@/lib/logger';

const log = createLogger('update-laws');

export const dynamic = 'force-dynamic';

async function handle(request: Request) {
  if (!isAuthorizedCronRequest(request.headers)) return unauthorizedResponse();

  try {
    const start = Date.now();
    const report = await checkLawUpdates((msg) => log.info(msg));

    if (report.changed.length > 0 || report.errors.length > 0) {
      await sendAdminAlert(
        report.changed.length > 0
          ? `Lovdatabase: ${report.changed.length} lov(e) har ny version`
          : 'Lovdatabase: kontrol fejlede for nogle love',
        formatLawReport(report)
      );
    }

    return NextResponse.json({
      mode: 'report-only',
      changed: report.changed,
      unchanged: report.unchanged.length,
      errors: report.errors,
      totalTime: `${Math.round((Date.now() - start) / 1000)}s`,
    });
  } catch (err) {
    log.error('Fejl:', err);
    return NextResponse.json({ error: 'Kontrol fejlede' }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
