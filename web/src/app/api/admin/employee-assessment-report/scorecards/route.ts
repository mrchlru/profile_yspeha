import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { buildFolderScoreCardBundle } from "@/lib/employeeAssessmentReport/scorecard/buildFolderScoreCardBundle";
import { screeningServerLog } from "@/lib/logging/screeningServerLog";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const querySchema = z.object({
  folderKey: z.string().min(1).max(300),
});

/**
 * ScoreCard по папке (этап 1 ТЗ, только главный администратор).
 */
export async function GET(
  req: NextRequest
): Promise<NextResponse<Awaited<ReturnType<typeof buildFolderScoreCardBundle>> | { error: string }>> {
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
    const bundle = await buildFolderScoreCardBundle(parsed.data.folderKey);
    if (!bundle) {
      return NextResponse.json({ error: "Нет сессий для папки" }, { status: 404 });
    }
    screeningServerLog("admin_employee_scorecards", "ok", {
      folderKey: parsed.data.folderKey,
      current: bundle.current.length,
      history: bundle.history.length,
    });
    return NextResponse.json(bundle);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    screeningServerLog("admin_employee_scorecards", "failed", {
      folderKey: parsed.data.folderKey,
      message: message.slice(0, 300),
    });
    return NextResponse.json({ error: "Ошибка расчёта ScoreCard" }, { status: 500 });
  }
}