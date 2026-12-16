import { NextRequest, NextResponse } from "next/server";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { buildPositionFitExportFileName, loadPositionFitReportDocument } from "@/lib/employeeAssessmentReport/fit/assemblePositionFitReportDocument";
import { getPositionFitReportDetail } from "@/lib/employeeAssessmentReport/fit/positionFitReportRepository";
import { buildPositionFitDocx } from "@/lib/employeeAssessmentReport/docx/buildPositionFitDocx";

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
  const doc = await loadPositionFitReportDocument(reportId);
  if (!doc) {
    return NextResponse.json({ error: "Отчёт не найден" }, { status: 404 });
  }
  const detail = await getPositionFitReportDetail(reportId);
  const buffer = await buildPositionFitDocx(doc);
  const fileName = buildPositionFitExportFileName({
    personDisplayName: doc.header.personDisplayName,
    positionTitle: doc.header.positionTitle,
    reportDateIso: detail?.createdAt ?? new Date().toISOString(),
    extension: "docx",
  });
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(fileName)}"`,
    },
  });
}