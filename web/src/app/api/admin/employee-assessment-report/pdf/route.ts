import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { buildConstructConsistencyMatrix } from "@/lib/employeeAssessmentReport/constructs/buildConstructConsistencyMatrix";
import { buildFolderAssessmentAnalysis } from "@/lib/employeeAssessmentReport/buildFolderAssessmentAnalysis";
import { generateEmployeeAssessmentReportPdfBuffer } from "@/lib/employeeAssessmentReport/pdf/generateEmployeeAssessmentReportPdf";
import type { EmployeeAssessmentAiReportV1 } from "@/lib/employeeAssessmentReport/types/aiReportTypes";
import { EMPLOYEE_ASSESSMENT_PROMPT_VERSION } from "@/lib/llm/employeeAssessmentLlmConfig";
import { formatMoscowDateTime } from "@/lib/datetime/moscowTime";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const bodySchema = z.object({
  folderKey: z.string().min(1).max(300),
  reportAudience: z.enum(["hr_full", "manager_brief", "employee_feedback"]).optional(),
  report: z.unknown(),
  modelLabel: z.string().max(120).optional(),
  verificationStatus: z.literal("ready"),
});

/**
 * PDF нового ИИ-отчёта — только после status ready (этап 6).
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Некорректное тело запроса" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  const analysis = await buildFolderAssessmentAnalysis(parsed.data.folderKey);
  if (!analysis) {
    return NextResponse.json({ error: "Нет сессий для папки" }, { status: 404 });
  }

  const aiReport = parsed.data.report as EmployeeAssessmentAiReportV1;
  const construct_matrix = buildConstructConsistencyMatrix(
    analysis.current,
    analysis.history
  );

  const buffer = await generateEmployeeAssessmentReportPdfBuffer({
    personDisplayName: analysis.personDisplayName,
    reportAudience: parsed.data.reportAudience ?? "hr_full",
    generatedAt: formatMoscowDateTime(new Date()),
    verificationStatus: "ready",
    promptVersion: EMPLOYEE_ASSESSMENT_PROMPT_VERSION,
    modelLabel: parsed.data.modelLabel ?? "ИИ-анализ",
    scorecards: analysis.current,
    construct_matrix,
    ai_report: aiReport,
  });

  const fileName = `employee-ai-report-${parsed.data.folderKey}.pdf`;
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(fileName)}"`,
    },
  });
}