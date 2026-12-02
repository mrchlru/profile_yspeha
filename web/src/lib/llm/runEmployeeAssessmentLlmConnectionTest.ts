import { OPENAI_JSON_RESPONSE_FORMAT } from "@/lib/ai/openaiPromptPolicy";
import {
  readEmployeeAssessmentLlmEnvStatus,
  resolveEmployeeAssessmentLlmModel,
  resolveEmployeeAssessmentLlmProvider,
} from "@/lib/llm/employeeAssessmentLlmConfig";
import { runEmployeeAssessmentLlmCompletion } from "@/lib/llm/employeeAssessmentLlmCompletion";

export type EmployeeAssessmentLlmConnectionTestResult = {
  env: ReturnType<typeof readEmployeeAssessmentLlmEnvStatus>;
  ok: boolean;
  provider: "openai" | "openrouter";
  model: string;
  durationMs: number | null;
  reply: string | null;
  message: string;
  error: string | null;
  hint: string | null;
};

const TEST_PROMPT = "Ответь JSON: {\"ping\": \"ok\"}";

/**
 * Проверяет активный провайдер ИИ-отчёта (OpenAI или OpenRouter).
 */
export async function runEmployeeAssessmentLlmConnectionTest(): Promise<EmployeeAssessmentLlmConnectionTestResult> {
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