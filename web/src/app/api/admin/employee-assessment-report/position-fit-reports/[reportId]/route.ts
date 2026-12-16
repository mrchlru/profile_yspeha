import { NextRequest, NextResponse } from "next/server";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { loadPositionFitReportDocument } from "@/lib/employeeAssessmentReport/fit/assemblePositionFitReportDocument";
import { getPositionFitReportDetail } from "@/lib/employeeAssessmentReport/fit/positionFitReportRepository";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ reportId: string }> };

export async function GET(
  req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { reportId } = await context.params;
  const detail = await getPositionFitReportDetail(reportId);
  if (!detail) {
    return NextResponse.json({ error: "Отчёт не найден" }, { status: 404 });
  }
  const document = await loadPositionFitReportDocument(reportId);
  if (!document) {
    return NextResponse.json({ error: "Не удалось собрать документ" }, { status: 500 });
  }
  return NextResponse.json({
    id: detail.id,
    status: detail.status,
    error: detail.error,
    hasReportText: detail.report_json !== null,
    document,
  });
}