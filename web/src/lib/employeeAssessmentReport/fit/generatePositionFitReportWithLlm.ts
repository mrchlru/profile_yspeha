import { anonymizeSessionRefForAi } from "@/lib/employeeAssessmentReport/anonymizeSubjectForAi";
import {
  buildPositionReportContext,
  type PositionReportContext,
} from "@/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import { buildPositionFitReportFallback } from "@/lib/employeeAssessmentReport/fit/buildPositionFitReportFallback";
import { normalizePositionReportAiJson } from "@/lib/employeeAssessmentReport/fit/normalizePositionReportAiJson";
import type { PositionReportAiPayload } from "@/lib/employeeAssessmentReport/fit/positionReportAiSchema";
import { positionReportAiSchema } from "@/lib/employeeAssessmentReport/fit/positionReportAiSchema";
import { POSITION_REPORT_JSON_CONTRACT } from "@/lib/employeeAssessmentReport/fit/positionReportJsonContract";
import { resolvePositionFitReportLlmValidation } from "@/lib/employeeAssessmentReport/fit/resolvePositionFitReportLlmValidation";
import { validatePositionReportAi } from "@/lib/employeeAssessmentReport/fit/validatePositionReportAi";
import type {
  PositionFitScoreResult,
  PositionProfileV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { POSITION_REPORT_SYSTEM_PROMPT_V1 } from "@/lib/employeeAssessmentReport/prompts/positionReportSystemPromptV1";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";
import { POSITION_FIT_PROMPT_VERSION_REPORT } from "@/lib/llm/employeeAssessmentLlmConfig";
import type { PositionFitLlmCallMeta } from "@/lib/llm/positionFitLlmTypes";
import { runPositionFitLlmJsonCall } from "@/lib/llm/positionFitLlmCompletion";

export type GeneratePositionFitReportWithLlmResult =
  | {
      ok: true;
      report: PositionReportAiPayload;
      llmMeta: PositionFitLlmCallMeta;
      usedFallback: boolean;
    }
  | { ok: false; error: string; usedFallback: boolean; report?: PositionReportAiPayload };

function loadSystemPrompt(): string {
  return POSITION_REPORT_SYSTEM_PROMPT_V1;
}

/**
 * Вызов `position_report_e`: заключение по готовому fit (ТЗ этап 5).
 */
export async function generatePositionFitReportWithLlm(input: {
  profile: PositionProfileV2;
  fit: PositionFitScoreResult;
  scorecards: ReadonlyArray<ScoreCard>;
  sessionRef: string;
}): Promise<GeneratePositionFitReportWithLlmResult> {
  const context = buildPositionReportContext(input);
  const sessionRef = anonymizeSessionRefForAi(input.sessionRef);
  const llm = await _callPositionReportLlm(context, sessionRef);
  if (!llm.ok) {
    return {
      ok: false,
      error: llm.error,
      usedFallback: true,
      report: buildPositionFitReportFallback(context),
    };
  }
  const checked = validatePositionReportAi({ context, payload: llm.data });
  if (checked.ok) {
    return {
      ok: true,
      report: checked.data,
      llmMeta: llm.meta,
      usedFallback: false,
    };
  }

  const retry = await _callPositionReportLlm(
    context,
    sessionRef,
    checked.issues.map((issue) => issue.message).join("\n")
  );
  if (!retry.ok) {
    return {
      ok: false,
      error: retry.error,
      usedFallback: true,
      report: buildPositionFitReportFallback(context),
    };
  }

  return resolvePositionFitReportLlmValidation({
    context,
    attempts: [
      { ok: true, data: llm.data, meta: llm.meta },
      { ok: true, data: retry.data, meta: retry.meta },
    ],
  });
}

async function _callPositionReportLlm(
  context: PositionReportContext,
  sessionRef: string,
  validationErrors?: string
): Promise<
  | { ok: true; data: PositionReportAiPayload; meta: PositionFitLlmCallMeta }
  | { ok: false; error: string }
> {
  const system = loadSystemPrompt();
  const userParts = [
    POSITION_REPORT_JSON_CONTRACT,
    "Контекст заключения (JSON):",
    JSON.stringify(context),
  ];
  if (validationErrors) {
    userParts.push("Исправь ответ. Ошибки проверки:", validationErrors);
  }

  const result = await runPositionFitLlmJsonCall({
    call: "position_report_e",
    promptVersion: POSITION_FIT_PROMPT_VERSION_REPORT,
    sessionRef,
    logKind: "position_report_e",
    responseFormat: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: userParts.join("\n\n") },
    ],
    parseJson: (text) => {
      try {
        const normalized = normalizePositionReportAiJson(JSON.parse(text), context);
        const parsed = positionReportAiSchema.safeParse(normalized);
        if (!parsed.success) {
          return { ok: false, error: parsed.error.message };
        }
        return { ok: true, data: parsed.data };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Невалидный JSON",
        };
      }
    },
  });

  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return { ok: true, data: result.data, meta: result.meta };
}