import type { PositionReportContext } from "@/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import { buildPositionFitReportFallback } from "@/lib/employeeAssessmentReport/fit/buildPositionFitReportFallback";
import type { PositionReportAiPayload } from "@/lib/employeeAssessmentReport/fit/positionReportAiSchema";
import { validatePositionReportAi } from "@/lib/employeeAssessmentReport/fit/validatePositionReportAi";
import type { PositionFitLlmCallMeta } from "@/lib/llm/positionFitLlmTypes";

export type PositionFitLlmAttemptResult =
  | { ok: true; data: unknown; meta: PositionFitLlmCallMeta }
  | { ok: false; error: string };

export type ResolvePositionFitReportLlmValidationResult =
  | {
      ok: true;
      report: PositionReportAiPayload;
      llmMeta: PositionFitLlmCallMeta;
      usedFallback: boolean;
    }
  | { ok: false; error: string; usedFallback: boolean; report: PositionReportAiPayload };

const STUB_META: PositionFitLlmCallMeta = {
  call: "position_report_e",
  model: "test",
  promptVersion: "test",
  promptTokens: null,
  completionTokens: null,
  durationMs: 0,
  status: "ok",
  httpStatus: 200,
  error: null,
};

/**
 * Проверяет до двух ответов ИИ; при двойной неудаче — шаблон (ТЗ 5.4, сценарий 8).
 */
export function resolvePositionFitReportLlmValidation(input: {
  context: PositionReportContext;
  attempts: ReadonlyArray<PositionFitLlmAttemptResult>;
}): ResolvePositionFitReportLlmValidationResult {
  const fallback = buildPositionFitReportFallback(input.context);
  let lastError = "Нет ответа ИИ";

  for (let index = 0; index < input.attempts.length; index += 1) {
    const attempt = input.attempts[index];
    if (!attempt.ok) {
      lastError = attempt.error;
      continue;
    }
    const checked = validatePositionReportAi({ context: input.context, payload: attempt.data });
    if (checked.ok) {
      return {
        ok: true,
        report: checked.data,
        llmMeta: attempt.meta,
        usedFallback: false,
      };
    }
    lastError = checked.issues.map((issue) => issue.message).join("; ");
  }

  return {
    ok: false,
    error: lastError,
    usedFallback: true,
    report: fallback,
  };
}

/** Заглушка meta для unit-тестов. */
export function positionFitLlmTestMeta(): PositionFitLlmCallMeta {
  return { ...STUB_META };
}