import { OPENAI_JSON_RESPONSE_FORMAT } from "@/lib/ai/openaiPromptPolicy";
import {
  POSITION_FIT_PROMPT_VERSION_PROFILE,
  readEmployeeAssessmentLlmEnvStatus,
  resolveEmployeeAssessmentLlmModel,
  resolveEmployeeAssessmentLlmProvider,
  resolvePositionFitModel,
} from "@/lib/llm/employeeAssessmentLlmConfig";
import { runEmployeeAssessmentLlmCompletion } from "@/lib/llm/employeeAssessmentLlmCompletion";
import { runPositionFitLlmCompletion } from "@/lib/llm/positionFitLlmCompletion";

export type EmployeeAssessmentLlmConnectionTestResult = {
  env: ReturnType<typeof readEmployeeAssessmentLlmEnvStatus>;
  ok: boolean;
  provider: "openai" | "openrouter" | "teamorouter";
  model: string;
  durationMs: number | null;
  reply: string | null;
  message: string;
  error: string | null;
  hint: string | null;
};

const TEST_PROMPT = "Ответь JSON: {\"ping\": \"ok\"}";

export type EmployeeAssessmentLlmTestScope = "employee_report" | "position_fit";

/**
 * Проверяет активный провайдер ИИ-отчёта (OpenAI или OpenRouter) либо TeamoRouter для должности.
 */
export async function runEmployeeAssessmentLlmConnectionTest(
  scope: EmployeeAssessmentLlmTestScope = "employee_report"
): Promise<EmployeeAssessmentLlmConnectionTestResult> {
  if (scope === "position_fit") {
    return _runPositionFitConnectionTest();
  }
  const env = readEmployeeAssessmentLlmEnvStatus();
  const provider = resolveEmployeeAssessmentLlmProvider();
  const model = resolveEmployeeAssessmentLlmModel("analysis_a", provider);

  const hasKey =
    provider === "openrouter" ? env.openRouter.hasApiKey : env.openAi.hasApiKey;

  if (!hasKey) {
    return {
      env,
      ok: false,
      provider,
      model,
      durationMs: null,
      reply: null,
      message: provider === "openrouter" ? "OpenRouter не настроен" : "OpenAI не настроен",
      error:
        provider === "openrouter"
          ? "Задайте OPENROUTER_API_KEY"
          : "Задайте OPENAI_API_KEY (пока провайдер openai)",
      hint: "missing_api_key",
    };
  }

  const result = await runEmployeeAssessmentLlmCompletion({
    call: "analysis_a",
    logKind: "employee_report_llm_test",
    sessionRef: "connection_test",
    responseFormat: OPENAI_JSON_RESPONSE_FORMAT,
    temperature: 0,
    maxCompletionTokens: 256,
    messages: [{ role: "user", content: TEST_PROMPT }],
  });

  if (!result.ok) {
    return {
      env,
      ok: false,
      provider: result.provider,
      model: result.model,
      durationMs: result.durationMs,
      reply: null,
      message: "Тестовый запрос не прошёл",
      error: result.error,
      hint: result.hint,
    };
  }

  return {
    env,
    ok: true,
    provider: result.provider,
    model: result.model,
    durationMs: result.durationMs,
    reply: result.text.slice(0, 200),
    message:
      provider === "openrouter"
        ? "OpenRouter отвечает (задел под Claude)"
        : "OpenAI отвечает (рабочий провайдер по умолчанию)",
    error: null,
    hint: null,
  };
}

async function _runPositionFitConnectionTest(): Promise<EmployeeAssessmentLlmConnectionTestResult> {
  const env = readEmployeeAssessmentLlmEnvStatus();
  const model = resolvePositionFitModel();

  if (!env.positionFit.hasTeamoRouterKey) {
    return {
      env,
      ok: false,
      provider: "teamorouter",
      model,
      durationMs: null,
      reply: null,
      message: "TeamoRouter не настроен",
      error: "Не задан ключ TeamoRouter",
      hint: "missing_api_key",
    };
  }

  const result = await runPositionFitLlmCompletion({
    call: "position_profile_d",
    logKind: "position_fit_llm_test",
    sessionRef: "connection_test",
    promptVersion: POSITION_FIT_PROMPT_VERSION_PROFILE,
    responseFormat: OPENAI_JSON_RESPONSE_FORMAT,
    messages: [{ role: "user", content: TEST_PROMPT }],
  });

  if (!result.ok) {
    return {
      env,
      ok: false,
      provider: "teamorouter",
      model: result.model,
      durationMs: result.durationMs,
      reply: null,
      message: "Тестовый запрос TeamoRouter не прошёл",
      error: result.error,
      hint: result.hint,
    };
  }

  return {
    env,
    ok: true,
    provider: "teamorouter",
    model: result.model,
    durationMs: result.durationMs,
    reply: result.text.slice(0, 200),
    message: "TeamoRouter отвечает (заключение о должности)",
    error: null,
    hint: null,
  };
}
