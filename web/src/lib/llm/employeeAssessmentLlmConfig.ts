import { resolveOpenAiChatModel } from "@/lib/ai/openaiHttp";

/** Поставщик LLM для ИИ-отчёта по оценке сотрудника (ТЗ §7). */
export type EmployeeAssessmentLlmProvider = "openai" | "openrouter";

/** Три вызова конвейера: A — профиль, B — соответствие должности, C — аудит согласованности. */
export type EmployeeAssessmentLlmCall = "analysis_a" | "fit_b" | "consistency_c";

export const EMPLOYEE_ASSESSMENT_PROMPT_VERSION = "report.system.v1" as const;

/** Slug в OpenRouter; при появлении claude-opus-5-5 в каталоге — задать через env. */
export const OPENROUTER_DEFAULT_MODEL_OPUS = "anthropic/claude-opus-4.5" as const;
export const OPENROUTER_DEFAULT_MODEL_SONNET = "anthropic/claude-sonnet-4.5" as const;

/**
 * Активный провайдер: по умолчанию OpenAI (ChatGPT). OpenRouter — когда задан ключ и
 * `EMPLOYEE_ASSESSMENT_LLM_PROVIDER=openrouter`.
 */
export function resolveEmployeeAssessmentLlmProvider(): EmployeeAssessmentLlmProvider {
  const raw = process.env.EMPLOYEE_ASSESSMENT_LLM_PROVIDER?.trim().toLowerCase();
  if (raw === "openrouter" && Boolean(process.env.OPENROUTER_API_KEY?.trim())) {
    return "openrouter";
  }
  return "openai";
}

/**
 * Плановый провайдер из env (без проверки ключа) — для админ-статуса.
 */
export function readEmployeeAssessmentLlmProviderPreference(): EmployeeAssessmentLlmProvider {
  const raw = process.env.EMPLOYEE_ASSESSMENT_LLM_PROVIDER?.trim().toLowerCase();
  return raw === "openrouter" ? "openrouter" : "openai";
}

/**
 * Модель для конкретного вызова с учётом провайдера.
 */
export function resolveEmployeeAssessmentLlmModel(
  call: EmployeeAssessmentLlmCall,
  provider: EmployeeAssessmentLlmProvider = resolveEmployeeAssessmentLlmProvider()
): string {
  if (provider === "openrouter") {
    return _resolveOpenRouterModel(call);
  }
  return _resolveOpenAiModel(call);
}

function _resolveOpenAiModel(call: EmployeeAssessmentLlmCall): string {
  const shared = process.env.EMPLOYEE_ASSESSMENT_OPENAI_MODEL?.trim();
  if (shared) {
    return shared;
  }
  const byCall = {
    analysis_a: process.env.EMPLOYEE_ASSESSMENT_OPENAI_MODEL_A?.trim(),
    fit_b: process.env.EMPLOYEE_ASSESSMENT_OPENAI_MODEL_B?.trim(),
    consistency_c: process.env.EMPLOYEE_ASSESSMENT_OPENAI_MODEL_C?.trim(),
  }[call];
  if (byCall) {
    return byCall;
  }
  return resolveOpenAiChatModel();
}

function _resolveOpenRouterModel(call: EmployeeAssessmentLlmCall): string {
  const shared = process.env.EMPLOYEE_ASSESSMENT_OPENROUTER_MODEL?.trim();
  if (shared) {
    return shared;
  }
  const byCall = {
    analysis_a: process.env.EMPLOYEE_ASSESSMENT_OPENROUTER_MODEL_A?.trim(),
    fit_b: process.env.EMPLOYEE_ASSESSMENT_OPENROUTER_MODEL_B?.trim(),
    consistency_c: process.env.EMPLOYEE_ASSESSMENT_OPENROUTER_MODEL_C?.trim(),
  }[call];
  if (byCall) {
    return byCall;
  }
  if (call === "consistency_c") {
    return (
      process.env.EMPLOYEE_ASSESSMENT_OPENROUTER_MODEL_SONNET?.trim() ??
      OPENROUTER_DEFAULT_MODEL_SONNET
    );
  }
  return process.env.EMPLOYEE_ASSESSMENT_OPENROUTER_MODEL_OPUS?.trim() ?? OPENROUTER_DEFAULT_MODEL_OPUS;
}

export type EmployeeAssessmentLlmEnvStatus = {
  providerPreference: EmployeeAssessmentLlmProvider;
  providerActive: EmployeeAssessmentLlmProvider;
  openAi: {
    hasApiKey: boolean;
    modelA: string;
    modelB: string;
    modelC: string;
  };
  openRouter: {
    hasApiKey: boolean;
    baseUrlHost: string | null;
    modelA: string;
    modelB: string;
    modelC: string;
  };
  promptVersion: typeof EMPLOYEE_ASSESSMENT_PROMPT_VERSION;
};

/**
 * Статус env для ИИ-отчёта (без секретов).
 */
export function readEmployeeAssessmentLlmEnvStatus(): EmployeeAssessmentLlmEnvStatus {
  const preference = readEmployeeAssessmentLlmProviderPreference();
  const active = resolveEmployeeAssessmentLlmProvider();
  const orBase = process.env.OPENROUTER_BASE_URL?.trim() || "https://openrouter.ai/api";
  return {
    providerPreference: preference,
    providerActive: active,
    openAi: {
      hasApiKey: Boolean(process.env.OPENAI_API_KEY?.trim()),
      modelA: resolveEmployeeAssessmentLlmModel("analysis_a", "openai"),
      modelB: resolveEmployeeAssessmentLlmModel("fit_b", "openai"),
      modelC: resolveEmployeeAssessmentLlmModel("consistency_c", "openai"),
    },
    openRouter: {
      hasApiKey: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
      baseUrlHost: _extractUrlHost(orBase),
      modelA: resolveEmployeeAssessmentLlmModel("analysis_a", "openrouter"),
      modelB: resolveEmployeeAssessmentLlmModel("fit_b", "openrouter"),
      modelC: resolveEmployeeAssessmentLlmModel("consistency_c", "openrouter"),
    },
    promptVersion: EMPLOYEE_ASSESSMENT_PROMPT_VERSION,
  };
}

function _extractUrlHost(url: string): string | null {
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).host;
  } catch {
    return null;
  }
}