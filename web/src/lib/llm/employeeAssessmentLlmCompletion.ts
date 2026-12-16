import {
  buildOpenAiChatRequestBody,
  classifyOpenAiHttpError,
  openAiFetchChatCompletions,
  openAiRequestHeaders,
  parseOpenAiChatCompletionJson,
  readResponseBodySnippet,
  type OpenAiChatMessage,
} from "@/lib/ai/openaiHttp";
import {
  type EmployeeAssessmentLlmCall,
  isPositionFitLlmCall,
  POSITION_FIT_PROMPT_VERSION_PROFILE,
  POSITION_FIT_PROMPT_VERSION_REPORT,
  resolveEmployeeAssessmentLlmModel,
  resolveEmployeeAssessmentLlmProviderForCall,
} from "@/lib/llm/employeeAssessmentLlmConfig";
import { runPositionFitLlmCompletion } from "@/lib/llm/positionFitLlmCompletion";
import {
  buildOpenRouterChatRequestBody,
  openRouterChatCompletionsUrl,
  openRouterFetch,
  openRouterRequestHeaders,
} from "@/lib/llm/openRouterHttp";
import { screeningServerLog } from "@/lib/logging/screeningServerLog";

export type EmployeeAssessmentLlmCompletionInput = {
  call: EmployeeAssessmentLlmCall;
  messages: ReadonlyArray<OpenAiChatMessage>;
  responseFormat: unknown;
  temperature?: number;
  maxCompletionTokens?: number;
  sessionRef: string;
  /** Префикс для screeningServerLog, например `employee_report_llm_a`. */
  logKind: string;
};

export type EmployeeAssessmentLlmCompletionResult =
  | {
      ok: true;
      text: string;
      provider: "openai" | "openrouter" | "teamorouter";
      model: string;
      durationMs: number;
    }
  | {
      ok: false;
      provider: "openai" | "openrouter" | "teamorouter";
      model: string;
      durationMs: number;
      httpStatus: number | null;
      error: string;
      hint: string | null;
    };

const MAX_RETRIES = 2;

/**
 * Структурированный вызов LLM для конвейера ИИ-отчёта: сейчас OpenAI, задел — OpenRouter (Claude).
 */
export async function runEmployeeAssessmentLlmCompletion(
  input: EmployeeAssessmentLlmCompletionInput
): Promise<EmployeeAssessmentLlmCompletionResult> {
  if (isPositionFitLlmCall(input.call)) {
    const routed = await runPositionFitLlmCompletion({
      call: input.call,
      messages: input.messages,
      responseFormat: input.responseFormat,
      promptVersion:
        input.call === "position_profile_d"
          ? POSITION_FIT_PROMPT_VERSION_PROFILE
          : POSITION_FIT_PROMPT_VERSION_REPORT,
      sessionRef: input.sessionRef,
      logKind: input.logKind,
    });
    if (!routed.ok) {
      return {
        ok: false,
        provider: "teamorouter",
        model: routed.model,
        durationMs: routed.durationMs,
        httpStatus: routed.meta.httpStatus,
        error: routed.error,
        hint: routed.hint,
      };
    }
    return {
      ok: true,
      text: routed.text,
      provider: "teamorouter",
      model: routed.model,
      durationMs: routed.durationMs,
    };
  }

  const provider = resolveEmployeeAssessmentLlmProviderForCall(input.call);
  const model = resolveEmployeeAssessmentLlmModel(input.call, provider);

  const apiKey =
    provider === "openrouter"
      ? process.env.OPENROUTER_API_KEY?.trim() ?? ""
      : process.env.OPENAI_API_KEY?.trim() ?? "";

  if (!apiKey) {
    const missing =
      provider === "openrouter" ? "OPENROUTER_API_KEY" : "OPENAI_API_KEY";
    screeningServerLog(input.logKind, "skipped_no_api_key", {
      call: input.call,
      provider,
      sessionRef: input.sessionRef,
    });
    return {
      ok: false,
      provider,
      model,
      durationMs: 0,
      httpStatus: null,
      error: `Не задан ${missing}`,
      hint: "missing_api_key",
    };
  }

  const body = JSON.stringify(
    provider === "openrouter"
      ? buildOpenRouterChatRequestBody({
          model,
          messages: input.messages,
          responseFormat: input.responseFormat,
          temperature: input.temperature,
          maxCompletionTokens: input.maxCompletionTokens ?? 20000,
        })
      : buildOpenAiChatRequestBody({
          model,
          messages: input.messages,
          responseFormat: input.responseFormat,
          temperature: input.temperature ?? 0.25,
          reasoningEffort: "low",
          maxCompletionTokens: input.maxCompletionTokens ?? 20000,
        })
  );

  const headers =
    provider === "openrouter"
      ? openRouterRequestHeaders(apiKey)
      : openAiRequestHeaders(apiKey);

  const started = Date.now();
  let lastStatus: number | null = null;
  let lastSnippet = "";

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res =
        provider === "openrouter"
          ? await openRouterFetch(openRouterChatCompletionsUrl(), {
              method: "POST",
              headers,
              body,
            })
          : await openAiFetchChatCompletions({ method: "POST", headers, body });

      lastStatus = res.status;

      if (!res.ok) {
        lastSnippet = await readResponseBodySnippet(res);
        const retriable = res.status === 429 || res.status >= 500;
        if (retriable && attempt < MAX_RETRIES) {
          continue;
        }
        screeningServerLog(input.logKind, "http_error", {
          call: input.call,
          provider,
          model,
          sessionRef: input.sessionRef,
          status: res.status,
          hint: classifyOpenAiHttpError(res.status, lastSnippet),
          attempt,
        });
        return {
          ok: false,
          provider,
          model,
          durationMs: Date.now() - started,
          httpStatus: res.status,
          error: "LLM вернул ошибку HTTP",
          hint: classifyOpenAiHttpError(res.status, lastSnippet),
        };
      }

      const json: unknown = await res.json();
      const parsed = parseOpenAiChatCompletionJson(json);
      const text = parsed?.text;
      if (!text) {
        screeningServerLog(input.logKind, "empty_choices", {
          call: input.call,
          provider,
          model,
          sessionRef: input.sessionRef,
          finishReason: parsed?.finishReason ?? null,
          refusal: parsed?.refusal ?? null,
        });
        return {
          ok: false,
          provider,
          model,
          durationMs: Date.now() - started,
          httpStatus: res.status,
          error: "Пустой ответ модели",
          hint: "empty_content",
        };
      }

      screeningServerLog(input.logKind, "success", {
        call: input.call,
        provider,
        model,
        sessionRef: input.sessionRef,
        durationMs: Date.now() - started,
        bytes: text.length,
      });

      return {
        ok: true,
        text,
        provider,
        model,
        durationMs: Date.now() - started,
      };
    } catch (err) {
      if (attempt < MAX_RETRIES) {
        continue;
      }
      screeningServerLog(input.logKind, "fetch_network_error", {
        call: input.call,
        provider,
        model,
        sessionRef: input.sessionRef,
        errorName: err instanceof Error ? err.name : "unknown",
      });
      return {
        ok: false,
        provider,
        model,
        durationMs: Date.now() - started,
        httpStatus: lastStatus,
        error: "Сеть или LLM недоступны",
        hint: "network",
      };
    }
  }

  return {
    ok: false,
    provider,
    model,
    durationMs: Date.now() - started,
    httpStatus: lastStatus,
    error: "Не удалось получить ответ LLM",
    hint: lastSnippet ? classifyOpenAiHttpError(lastStatus ?? 0, lastSnippet) : null,
  };
}