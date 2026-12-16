import { resolveOpenAiChatModel } from "@/lib/ai/openaiHttp";

/** Поставщик LLM для ИИ-отчёта по оценке сотрудника (ТЗ §7). */
export type EmployeeAssessmentLlmProvider = "openai" | "openrouter" | "teamorouter";

/** Конвейер ИИ-отчёта и заключения о должности (ТЗ этап 1). */
export type EmployeeAssessmentLlmCall =
  | "analysis_a"
  | "fit_b"
  | "consistency_c"
  | "position_profile_d"
  | "position_report_e";

export type PositionFitLlmCall = "position_profile_d" | "position_report_e";

type EmployeeAssessmentReportLlmCall = Exclude<EmployeeAssessmentLlmCall, PositionFitLlmCall>;

export const POSITION_FIT_PROMPT_VERSION_PROFILE = "position.profile_d.v1" as const;
export const POSITION_FIT_PROMPT_VERSION_REPORT = "position.report_e.v1" as const;

const POSITION_FIT_LLM_CALLS: ReadonlySet<PositionFitLlmCall> = new Set([
  "position_profile_d",
  "position_report_e",
]);

export function isPositionFitLlmCall(
  call: EmployeeAssessmentLlmCall
): call is PositionFitLlmCall {
  return POSITION_FIT_LLM_CALLS.has(call as PositionFitLlmCall);
}

export const EMPLOYEE_ASSESSMENT_PROMPT_VERSION = "report.system.v1" as const;

/** Модели OpenRouter для старого конвейера ИИ-отчёта (analysis/fit/consistency). */
export const OPENROUTER_DEFAULT_MODEL_OPUS = "anthropic/claude-opus-4.5" as const;
export const OPENROUTER_DEFAULT_MODEL_SONNET = "anthropic/claude-sonnet-4.5" as const;

/** Claude Opus 5.5 в каталоге TeamoRouter (OpenAI-compatible). */
export const TEAMOROUTER_DEFAULT_MODEL_OPUS = "claude-opus-5-5" as const;

/**
 * Активный провайдер: по умолчанию OpenAI (ChatGPT). OpenRouter — когда задан ключ и
 * `EMPLOYEE_ASSESSMENT_LLM_PROVIDER=openrouter`.
 */
/**
 * Провайдер для конкретного вызова: заключение о должности — только TeamoRouter.
 */
export function resolveEmployeeAssessmentLlmProviderForCall(
  call: EmployeeAssessmentLlmCall
): EmployeeAssessmentLlmProvider {
  if (isPositionFitLlmCall(call)) {
    return "teamorouter";
  }
  return resolveEmployeeAssessmentLlmProvider();
}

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
/** Модель TeamoRouter для ДИ → профиль и текст заключения (общая). */
export function resolvePositionFitModel(): string {
  return process.env.POSITION_FIT_MODEL?.trim() ?? TEAMOROUTER_DEFAULT_MODEL_OPUS;
}

export function resolveEmployeeAssessmentLlmModel(
  call: EmployeeAssessmentLlmCall,
  provider: EmployeeAssessmentLlmProvider = resolveEmployeeAssessmentLlmProviderForCall(call)
): string {
  if (isPositionFitLlmCall(call) || provider === "teamorouter") {
    return resolvePositionFitModel();
  }
  const reportCall = call as EmployeeAssessmentReportLlmCall;
  if (provider === "openrouter") {
    return _resolveOpenRouterModel(reportCall);
  }
  return _resolveOpenAiModel(reportCall);
}

function _resolveOpenAiModel(call: EmployeeAssessmentReportLlmCall): string {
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

function _resolveOpenRouterModel(call: EmployeeAssessmentReportLlmCall): string {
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
  positionFit: {
    hasTeamoRouterKey: boolean;
    baseUrlHost: string | null;
    model: string;
    promptProfileVersion: typeof POSITION_FIT_PROMPT_VERSION_PROFILE;
    promptReportVersion: typeof POSITION_FIT_PROMPT_VERSION_REPORT;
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
  const teamoBase =
    process.env.TEAMOROUTER_BASE_URL?.trim() || "https://api.teamorouter.com/v1";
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
    positionFit: {
      hasTeamoRouterKey: Boolean(process.env.TEAMOROUTER_API_KEY?.trim()),
      baseUrlHost: _extractUrlHost(teamoBase),
      model: resolvePositionFitModel(),
      promptProfileVersion: POSITION_FIT_PROMPT_VERSION_PROFILE,
      promptReportVersion: POSITION_FIT_PROMPT_VERSION_REPORT,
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