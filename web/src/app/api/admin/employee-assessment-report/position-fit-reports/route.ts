import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { getPositionFitReportDetail } from "@/lib/employeeAssessmentReport/fit/positionFitReportRepository";
import { listPositionFitReportsForFolder } from "@/lib/employeeAssessmentReport/fit/positionFitReportRepository";
import { runPositionFitReport } from "@/lib/employeeAssessmentReport/fit/runPositionFitReport";
import { resolvePositionProfileForInvite } from "@/lib/positionProfiles/positionProfileRepository";

export const dynamic = "force-dynamic";

const postSchema = z.object({
  folderKey: z.string().trim().min(1),
  positionProfileId: z.string().trim().min(1),
});

export async function GET(req: NextRequest): Promise<NextResponse> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const folderKey = req.nextUrl.searchParams.get("folderKey")?.trim() ?? "";
  if (!folderKey) {
    return NextResponse.json({ error: "folderKey обязателен" }, { status: 400 });
  }
  const items = await listPositionFitReportsForFolder(folderKey);
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректные данные" }, { status: 400 });
  }
  const resolved = await resolvePositionProfileForInvite(parsed.data.positionProfileId);
  if (!resolved) {
    return NextResponse.json({ error: "Должность не опубликована" }, { status: 400 });
  }
  const result = await runPositionFitReport({
    folderKey: parsed.data.folderKey,
    positionProfileVersionId: resolved.positionProfileVersionId,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  const detail = await getPositionFitReportDetail(result.reportId);
  return NextResponse.json({ ok: true, result, detail });
}