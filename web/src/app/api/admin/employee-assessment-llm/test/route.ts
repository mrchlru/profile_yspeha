import { NextRequest, NextResponse } from "next/server";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { readEmployeeAssessmentLlmEnvStatus } from "@/lib/llm/employeeAssessmentLlmConfig";
import {
  runEmployeeAssessmentLlmConnectionTest,
  type EmployeeAssessmentLlmConnectionTestResult,
  type EmployeeAssessmentLlmTestScope,
} from "@/lib/llm/runEmployeeAssessmentLlmConnectionTest";
import { screeningServerLog } from "@/lib/logging/screeningServerLog";

export const dynamic = "force-dynamic";

/**
 * Статус LLM для ИИ-отчёта по оценке (OpenAI сейчас, OpenRouter/Claude — задел).
 */
export async function GET(
  req: NextRequest
): Promise<
  NextResponse<
    | {
        env: ReturnType<typeof readEmployeeAssessmentLlmEnvStatus>;
      }
    | { error: string }
  >
> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  return NextResponse.json({ env: readEmployeeAssessmentLlmEnvStatus() });
}

/**
 * Тестовый вызов активного провайдера.
 */
export async function POST(
  req: NextRequest
): Promise<NextResponse<EmployeeAssessmentLlmConnectionTestResult | { error: string }>> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let scope: EmployeeAssessmentLlmTestScope = "employee_report";
  try {
    const body = (await req.json()) as { scope?: string };
    if (body.scope === "position_fit") {
      scope = "position_fit";
    }
  } catch {
    // тело не обязательно
  }
  const result = await runEmployeeAssessmentLlmConnectionTest(scope);
  screeningServerLog("admin_employee_assessment_llm_test", result.ok ? "ok" : "failed", {
    provider: result.provider,
    model: result.model,
    hint: result.hint,
  });
  return NextResponse.json(result, { status: result.ok ? 200 : 503 });
}