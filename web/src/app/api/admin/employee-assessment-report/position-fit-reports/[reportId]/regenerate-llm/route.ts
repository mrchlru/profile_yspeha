import { NextRequest, NextResponse } from "next/server";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { regeneratePositionFitReportLlm } from "@/lib/employeeAssessmentReport/fit/regeneratePositionFitReportLlm";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ reportId: string }> };

export async function POST(
  req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { reportId } = await context.params;
  const result = await regeneratePositionFitReportLlm(reportId);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, status: result.status });
}