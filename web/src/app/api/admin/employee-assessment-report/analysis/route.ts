import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { buildFolderAssessmentAnalysis } from "@/lib/employeeAssessmentReport/buildFolderAssessmentAnalysis";
import { screeningServerLog } from "@/lib/logging/screeningServerLog";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const querySchema = z.object({
  folderKey: z.string().min(1).max(300),
});

/**
 * Полный анализ папки: ScoreCard + риски + архетипы (ТЗ этап 1–2).
 */
export async function GET(
  req: NextRequest
): Promise<NextResponse<Awaited<ReturnType<typeof buildFolderAssessmentAnalysis>> | { error: string }>> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = querySchema.safeParse({
    folderKey: req.nextUrl.searchParams.get("folderKey") ?? "",
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Укажите folderKey" }, { status: 400 });
  }

  try {
    const analysis = await buildFolderAssessmentAnalysis(parsed.data.folderKey);
    if (!analysis) {
      return NextResponse.json({ error: "Нет сессий для папки" }, { status: 404 });
    }
    screeningServerLog("admin_employee_analysis", "ok", {
      folderKey: parsed.data.folderKey,
      rules: analysis.rule_flags.length,
      archetypes: analysis.archetypes.length,
    });
    return NextResponse.json(analysis);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    screeningServerLog("admin_employee_analysis", "failed", {
      folderKey: parsed.data.folderKey,
      message: message.slice(0, 300),
    });
    return NextResponse.json({ error: "Ошибка анализа" }, { status: 500 });
  }
}