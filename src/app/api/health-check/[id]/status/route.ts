/**
 * GET /api/health-check/[id]/status
 * Polling endpoint for analysis progress.
 */

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sweepIfStuck } from "@/lib/health-check-sweeper";

const STEPS: Record<string, number> = {
  pending: 0,
  profiling: 0.10,
  analyzing_1: 0.22,
  analyzing_2: 0.34,
  analyzing_3: 0.46,
  analyzing_4: 0.58,
  analyzing_5: 0.70,
  orchestrating: 0.82,
  verifying: 0.90,
  complete: 1,
  error: 1,
};

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: "ID mangler" }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("health_checks")
      .select("id, email, payment_status, updated_at, status, analysis_status, analysis_step, partial_results")
      .eq("id", id)
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Rapport ikke fundet" }, { status: 404 });
    }

    // Doven sweep: en analyse uden livstegn i mere end 10 min er død (maxDuration er 300 s).
    if (data.status === "processing") {
      const swept = await sweepIfStuck(supabase, {
        id: data.id as string,
        email: data.email as string,
        payment_status: data.payment_status as string,
        status: data.status as string,
        updated_at: data.updated_at as string,
      });
      if (swept) {
        return NextResponse.json({
          status: "failed",
          analysisStatus: "error",
          step: "Analysen blev afbrudt og kunne ikke gennemføres",
          progress: 1,
          completedAreas: 0,
        });
      }
    }

    const status = (data.analysis_status as string) ?? "pending";
    const progress = STEPS[status] ?? 0;
    const partial = data.partial_results as { completedAreas?: string[] } | null;

    return NextResponse.json({
      status: data.status,
      analysisStatus: status,
      step: data.analysis_step ?? "",
      progress,
      completedAreas: partial?.completedAreas?.length ?? 0,
    });
  } catch {
    return NextResponse.json(
      { error: "Kunne ikke hente status" },
      { status: 500 }
    );
  }
}
