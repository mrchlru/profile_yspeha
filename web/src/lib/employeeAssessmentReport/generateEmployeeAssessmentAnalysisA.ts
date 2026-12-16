import type { EmployeeAssessmentAiReportV1 } from "@/lib/employeeAssessmentReport/types/aiReportTypes";
import type { ConsistencyAuditIssue } from "@/lib/employeeAssessmentReport/types/consistencyAuditTypes";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";
import { buildEmployeeAssessmentSystemPrompt } from "@/lib/employeeAssessmentReport/knowledge/buildEmployeeAssessmentSystemPrompt";
import { runEmployeeAssessmentLlmCompletion } from "@/lib/llm/employeeAssessmentLlmCompletion";
import {
  EMPLOYEE_ASSESSMENT_PROMPT_VERSION,
  resolveEmployeeAssessmentLlmModel,
  resolveEmployeeAssessmentLlmProvider,
} from "@/lib/llm/employeeAssessmentLlmConfig";
import { screeningServerLog } from "@/lib/logging/screeningServerLog";

export type EmployeeAssessmentAnalysisInput = {
  reportAudience: "hr_full" | "manager_brief" | "employee_feedback";
  subject: {
    display_name: string;
    role_context: "кандидат" | "сотрудник";
    current_position?: string | null;
  };
  scorecards: ReadonlyArray<ScoreCard>;
  history: ReadonlyArray<ScoreCard>;
  rule_flags: ReadonlyArray<unknown>;
  archetypes: ReadonlyArray<unknown>;
  quality_flags: ReadonlyArray<string>;
  missing_methods: ReadonlyArray<string>;
  sessionRef: string;
  /** Повторный вызов после validateAiReport или аудита C. */
  revision?: {
    code_validation_errors?: ReadonlyArray<string>;
    consistency_issues?: ReadonlyArray<ConsistencyAuditIssue>;
    previous_report?: EmployeeAssessmentAiReportV1;
  };
};

export type EmployeeAssessmentAnalysisResult = {
  ok: true;
  report: EmployeeAssessmentAiReportV1;
  provider: "openai" | "openrouter" | "teamorouter";
  model: string;
  promptVersion: typeof EMPLOYEE_ASSESSMENT_PROMPT_VERSION;
} | {
  ok: false;
  error: string;
};

/**
 * Вызов A: интегральный ИИ-профиль по ScoreCard (ТЗ §7).
 * Провайдер: сейчас OpenAI; Claude — через OpenRouter при `EMPLOYEE_ASSESSMENT_LLM_PROVIDER=openrouter`.
 */
export type GenerateEmployeeAssessmentAnalysisAOptions = {
  methodIds: ReadonlyArray<string>;
  responseFormat: unknown;
};

export async function generateEmployeeAssessmentAnalysisA(
  input: EmployeeAssessmentAnalysisInput,
  options: GenerateEmployeeAssessmentAnalysisAOptions
): Promise<EmployeeAssessmentAnalysisResult> {
  const system = buildEmployeeAssessmentSystemPrompt(options.methodIds);

  const userPayload = {
    report_audience: input.reportAudience,
    subject: input.subject,
    scorecards: input.scorecards,
    history: input.history,
    rule_flags: input.rule_flags,
    archetypes: input.archetypes,
    quality_flags: input.quality_flags,
    missing_methods: input.missing_methods,
    revision: input.revision ?? null,
    promptVersion: system.promptVersion,
    knowledgeVersion: system.knowledgeVersion,
    knowledgeMethods: system.knowledgeLoaded,
  };

  const completion = await runEmployeeAssessmentLlmCompletion({
    call: "analysis_a",
    logKind: "employee_report_llm_a",
    sessionRef: input.sessionRef,
    responseFormat: options.responseFormat,
    temperature: 0.2,
    messages: [
      { role: "system", content: system.text },
      {
        role: "user",
        content: JSON.stringify(userPayload),
      },
    ],
  });

  if (!completion.ok) {
    return { ok: false, error: completion.error };
  }

  let parsed: EmployeeAssessmentAiReportV1;
  try {
    parsed = JSON.parse(completion.text) as EmployeeAssessmentAiReportV1;
  } catch {
    screeningServerLog("employee_report_llm_a", "json_parse_failed", {
      sessionRef: input.sessionRef,
    });
    return { ok: false, error: "Модель вернула невалидный JSON" };
  }

  return {
    ok: true,
    report: parsed,
    provider: completion.provider,
    model: completion.model,
    promptVersion: EMPLOYEE_ASSESSMENT_PROMPT_VERSION,
  };
}

/**
 * Краткая метка для сохранения в БД отчёта (аудит генерации).
 */
export function readEmployeeAssessmentLlmAuditMeta(): {
  provider: ReturnType<typeof resolveEmployeeAssessmentLlmProvider>;
  model: string;
  promptVersion: typeof EMPLOYEE_ASSESSMENT_PROMPT_VERSION;
} {
  const provider = resolveEmployeeAssessmentLlmProvider();
  return {
    provider,
    model: resolveEmployeeAssessmentLlmModel("analysis_a", provider),
    promptVersion: EMPLOYEE_ASSESSMENT_PROMPT_VERSION,
  };
}