import type { OpenAiChatMessage } from "@/lib/ai/openaiHttp";
import { readResponseBodySnippet } from "@/lib/ai/openaiHttp";
import {
  isPositionFitLlmCall,
  resolveEmployeeAssessmentLlmModel,
  resolveEmployeeAssessmentLlmProviderForCall,
  type PositionFitLlmCall,
} from "@/lib/llm/employeeAssessmentLlmConfig";
import type { PositionFitLlmCallMeta } from "@/lib/llm/positionFitLlmTypes";
import {
  buildTeamoRouterMessagesBody,
  parseTeamoRouterErrorSnippet,
  parseTeamoRouterMessageText,
  parseTeamoRouterMessageUsage,
  teamoRouterAnthropicHeaders,
  teamoRouterFetch,
  teamoRouterMessagesUrl,
} from "@/lib/llm/teamoRouterHttp";
import { screeningServerLog } from "@/lib/logging/screeningServerLog";

/** Thinking Opus 5.5 ест часть max_tokens — запас под текст JSON-заключения. */
const POSITION_FIT_MAX_TOKENS = 16_000;
const POSITION_FIT_TIMEOUT_MS = 120_000;
const RETRY_DELAYS_MS = [5_000, 15_000] as const;

export type PositionFitLlmCompletionInput = {
  call: PositionFitLlmCall;
  messages: ReadonlyArray<OpenAiChatMessage>;
  responseFormat: unknown;
  promptVersion: string;
  sessionRef: string;
  logKind: string;
};

export type PositionFitLlmCompletionResult =
  | {
      ok: true;
      text: string;
      model: string;
      durationMs: number;
      meta: PositionFitLlmCallMeta;
    }
  | {
      ok: false;
      model: string;
      durationMs: number;
      error: string;
      hint: string | null;
      meta: PositionFitLlmCallMeta;
    };

export type PositionFitJsonParseResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/**
 * Вызов TeamoRouter для заключения о должности (Claude через Anthropic Messages API).
 */
export async function runPositionFitLlmCompletion(
  input: PositionFitLlmCompletionInput
): Promise<PositionFitLlmCompletionResult> {
  const provider = resolveEmployeeAssessmentLlmProviderForCall(input.call);
  if (provider !== "teamorouter" || !isPositionFitLlmCall(input.call)) {
    throw new Error("runPositionFitLlmCompletion: invalid call");
  }
  const model = resolveEmployeeAssessmentLlmModel(input.call, "teamorouter");
  const apiKey = process.env.TEAMOROUTER_API_KEY?.trim() ?? "";
  const baseMeta = {
    call: input.call,
    model,
    promptVersion: input.promptVersion,
    promptTokens: null,
    completionTokens: null,
  };

  if (!apiKey) {
    const meta: PositionFitLlmCallMeta = {
      ...baseMeta,
      durationMs: 0,
      status: "error",
      httpStatus: null,
      error: "Не задан ключ TeamoRouter",
    };
    screeningServerLog(input.logKind, "skipped_no_api_key", {
      call: input.call,
      sessionRef: input.sessionRef,
    });
    return {
      ok: false,
      model,
      durationMs: 0,
      error: "Не задан ключ TeamoRouter",
      hint: "missing_api_key",
      meta,
    };
  }

  const body = JSON.stringify(
    buildTeamoRouterMessagesBody({
      model,
      messages: input.messages,
      maxTokens: POSITION_FIT_MAX_TOKENS,
      effort: "low",
    })
  );
  const headers = teamoRouterAnthropicHeaders(apiKey);
  const started = Date.now();
  let lastStatus: number | null = null;
  let lastSnippet = "";

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
    if (attempt > 0) {
      await _sleep(RETRY_DELAYS_MS[attempt - 1] ?? 15_000);
    }
    try {
      const res = await teamoRouterFetch(teamoRouterMessagesUrl(), {
        method: "POST",
        headers,
        body,
        signal: AbortSignal.timeout(POSITION_FIT_TIMEOUT_MS),
      });
      lastStatus = res.status;

      if (!res.ok) {
        lastSnippet = await readResponseBodySnippet(res);
        const parsedErr = parseTeamoRouterErrorSnippet(lastSnippet);
        const retriable = res.status === 429 || res.status >= 500;
        if (retriable && attempt < RETRY_DELAYS_MS.length) {
          continue;
        }
        const meta = _errorMeta(baseMeta, started, lastStatus, parsedErr.message);
        screeningServerLog(input.logKind, "http_error", {
          call: input.call,
          sessionRef: input.sessionRef,
          status: res.status,
          attempt,
          hint: parsedErr.hint,
          errorSnippet: lastSnippet.slice(0, 400),
        });
        return {
          ok: false,
          model,
          durationMs: meta.durationMs,
          error: parsedErr.message,
          hint: parsedErr.hint,
          meta,
        };
      }

      const json: unknown = await res.json();
      const text = parseTeamoRouterMessageText(json);
      const usage = parseTeamoRouterMessageUsage(json);
      if (!text) {
        const meta = _errorMeta(baseMeta, started, res.status, "Пустой ответ модели");
        meta.promptTokens = usage.promptTokens;
        meta.completionTokens = usage.completionTokens;
        return {
          ok: false,
          model,
          durationMs: meta.durationMs,
          error: "Пустой ответ модели",
          hint: "empty_content",
          meta,
        };
      }

      const meta: PositionFitLlmCallMeta = {
        ...baseMeta,
        durationMs: Date.now() - started,
        status: "ok",
        httpStatus: res.status,
        error: null,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
      };
      screeningServerLog(input.logKind, "success", {
        call: input.call,
        sessionRef: input.sessionRef,
        durationMs: meta.durationMs,
        promptTokens: meta.promptTokens,
        completionTokens: meta.completionTokens,
      });
      return { ok: true, text, model, durationMs: meta.durationMs, meta };
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === "TimeoutError";
      if (attempt < RETRY_DELAYS_MS.length && !isTimeout) {
        continue;
      }
      const meta = _errorMeta(
        baseMeta,
        started,
        lastStatus,
        isTimeout ? "Превышено время ожидания ответа (120 с)" : "Сеть или LLM недоступны"
      );
      screeningServerLog(input.logKind, "fetch_network_error", {
        call: input.call,
        sessionRef: input.sessionRef,
        errorName: err instanceof Error ? err.name : "unknown",
      });
      return {
        ok: false,
        model,
        durationMs: meta.durationMs,
        error: meta.error ?? "Сеть или LLM недоступны",
        hint: isTimeout ? "timeout" : "network",
        meta,
      };
    }
  }

  const meta = _errorMeta(baseMeta, started, lastStatus, "Не удалось получить ответ LLM");
  return {
    ok: false,
    model,
    durationMs: meta.durationMs,
    error: meta.error ?? "Не удалось получить ответ LLM",
    hint: lastSnippet ? parseTeamoRouterErrorSnippet(lastSnippet).hint : null,
    meta,
  };
}

/**
 * JSON-вызов с zod/парсером и одним повтором при ошибке валидации (ТЗ этап 1.4).
 */
export async function runPositionFitLlmJsonCall<T>(
  input: PositionFitLlmCompletionInput & {
    parseJson: (text: string) => PositionFitJsonParseResult<T>;
  }
): Promise<
  | { ok: true; data: T; meta: PositionFitLlmCallMeta; model: string; durationMs: number }
  | { ok: false; error: string; hint: string | null; meta: PositionFitLlmCallMeta }
> {
  let first = await runPositionFitLlmCompletion(input);
  if (!first.ok) {
    return { ok: false, error: first.error, hint: first.hint, meta: first.meta };
  }
  const parsed = input.parseJson(first.text);
  if (parsed.ok) {
    return {
      ok: true,
      data: parsed.data,
      meta: first.meta,
      model: first.model,
      durationMs: first.durationMs,
    };
  }

  const retryMessages: OpenAiChatMessage[] = [
    ...input.messages,
    { role: "assistant", content: first.text },
    {
      role: "user",
      content:
        `Ответ не прошёл проверку схемы. Исправь и верни только JSON.\nОшибки:\n${parsed.error}`,
    },
  ];
  first = await runPositionFitLlmCompletion({ ...input, messages: retryMessages });
  if (!first.ok) {
    return { ok: false, error: first.error, hint: first.hint, meta: first.meta };
  }
  const reparsed = input.parseJson(first.text);
  if (!reparsed.ok) {
    return {
      ok: false,
      error: `JSON не прошёл проверку: ${reparsed.error}`,
      hint: "validation_failed",
      meta: first.meta,
    };
  }
  return {
    ok: true,
    data: reparsed.data,
    meta: first.meta,
    model: first.model,
    durationMs: first.durationMs,
  };
}

function _errorMeta(
  base: Omit<PositionFitLlmCallMeta, "durationMs" | "status" | "httpStatus" | "error">,
  startedMs: number,
  httpStatus: number | null,
  error: string
): PositionFitLlmCallMeta {
  return {
    ...base,
    durationMs: Date.now() - startedMs,
    status: "error",
    httpStatus,
    error,
  };
}

function _sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
