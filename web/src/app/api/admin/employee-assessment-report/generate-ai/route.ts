import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { runEmployeeAssessmentReportAi } from "@/lib/employeeAssessmentReport/runEmployeeAssessmentReportAi";
import { screeningServerLog } from "@/lib/logging/screeningServerLog";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({
  folderKey: z.string().min(1).max(300),
  reportAudience: z.enum(["hr_full", "manager_brief", "employee_feedback"]).optional(),
  roleContext: z.enum(["кандидат", "сотрудник"]).optional(),
  currentPosition: z.string().max(200).nullable().optional(),
  useStrictSchema: z.boolean().optional(),
  mode: z.enum(["full", "lite"]).optional(),
});

/**
 * Вызов A: ScoreCard + rules → ИИ-отчёт JSON (этап 4 ТЗ).
 */
export async function POST(
  req: NextRequest
): Promise<
  NextResponse<
    | Awaited<ReturnType<typeof runEmployeeAssessmentReportAi>>
    | { error: string }
  >
> {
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

  try {
    const result = await runEmployeeAssessmentReportAi(parsed.data);
    if (!result) {
      return NextResponse.json({ error: "Нет сессий для папки" }, { status: 404 });
    }

    screeningServerLog("admin_employee_generate_ai", result.status, {
      folderKey: parsed.data.folderKey,
      provider: result.ai.ok ? result.ai.provider : null,
      validationOk: result.validation.ok,
      pdf_ready: result.pdf_ready,
    });

    if (result.status === "failed" && !result.ai.ok) {
      return NextResponse.json(
        {
          ...result,
          error: result.ai.ok ? undefined : result.ai.error,
        },
        { status: 503 }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    screeningServerLog("admin_employee_generate_ai", "error", {
      folderKey: parsed.data.folderKey,
      message: message.slice(0, 300),
    });
    return NextResponse.json({ error: "Ошибка генерации ИИ-отчёта" }, { status: 500 });
  }
}