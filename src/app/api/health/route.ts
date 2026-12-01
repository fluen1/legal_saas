import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

/**
 * GET /api/health — til uptime-monitor.
 * Returnerer commit-sha (VERCEL_GIT_COMMIT_SHA) og et Supabase-ping.
 * 200 når databasen svarer, 503 når den ikke gør. Ingen hemmeligheder i svaret.
 */
export async function GET() {
  const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'dev';

  let supabase: 'ok' | 'error' | 'unconfigured' = 'unconfigured';
  let latencyMs: number | null = null;

  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const started = Date.now();
    try {
      const { error } = await createAdminClient()
        .from('health_checks')
        .select('id', { head: true, count: 'exact' })
        .limit(1);
      supabase = error ? 'error' : 'ok';
    } catch {
      supabase = 'error';
    }
    latencyMs = Date.now() - started;
  }

  const healthy = supabase === 'ok';

  return NextResponse.json(
    {
      status: healthy ? 'ok' : 'degraded',
      version,
      supabase,
      supabaseLatencyMs: latencyMs,
      timestamp: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503, headers: { 'Cache-Control': 'no-store' } }
  );
}
