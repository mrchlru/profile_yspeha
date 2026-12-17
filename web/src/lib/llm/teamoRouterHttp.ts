import type { OpenAiChatMessage } from "@/lib/ai/openaiHttp";

/**
 * HTTP-клиент TeamoRouter для Claude: Anthropic Messages API (рекомендуемый путь).
 * Docs: https://teamorouter.com/docs/messages
 * Ключ: TEAMOROUTER_API_KEY.
 */

export function normalizeTeamoRouterRootUrl(): string {
  const raw = process.env.TEAMOROUTER_BASE_URL?.trim() || "https://api.teamorouter.com";
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withScheme.replace(/\/$/, "").replace(/\/v1$/i, "");
}

/** POST /v1/messages — нативный Anthropic для Claude. */
export function teamoRouterMessagesUrl(): string {
  return `${normalizeTeamoRouterRootUrl()}/v1/messages`;
}

export function teamoRouterAnthropicHeaders(apiKey: string): Record<string, string> {
  return {
    "x-api-key": apiKey,
    "anthropic-version": "2023-06-01",
    "Content-Type": "application/json",
  };
}

export type TeamoRouterEffort = "low" | "medium" | "high" | "xhigh" | "max";

export type BuildTeamoRouterMessagesBodyInput = {
  model: string;
  messages: ReadonlyArray<OpenAiChatMessage>;
  maxTokens: number;
  temperature?: number;
  /**
   * Глубина adaptive thinking у Claude Opus 5.5 (thinking всегда включён).
   * Без `low` модель часто съедает весь `max_tokens` на размышление → thinking_budget_exhausted.
   */
  effort?: TeamoRouterEffort;
};

/**
 * Тело Anthropic Messages: system отдельно, в messages только user/assistant.
 * response_format OpenAI сюда не передаём — JSON просим в промте.
 * Thinking type enabled/disabled для opus-5-5 не шлём — только effort.
 */
export function buildTeamoRouterMessagesBody(
  input: BuildTeamoRouterMessagesBodyInput
): Record<string, unknown> {
  const systemParts: string[] = [];
  const messages: Array<{ role: "user" | "assistant"; content: string }> = [];

  for (const row of input.messages) {
    const content = typeof row.content === "string" ? row.content : String(row.content ?? "");
    if (row.role === "system") {
      if (content.trim()) {
        systemParts.push(content);
      }
      continue;
    }
    if (row.role === "user" || row.role === "assistant") {
      messages.push({ role: row.role, content });
    }
  }

  if (messages.length === 0) {
    messages.push({ role: "user", content: "Ответь JSON: {\"ping\": \"ok\"}" });
  }

  const body: Record<string, unknown> = {
    model: input.model,
    max_tokens: input.maxTokens,
    messages,
  };
  if (systemParts.length > 0) {
    body.system = systemParts.join("\n\n");
  }
  // Opus 5.5: thinking всегда on; depth — только через output_config.effort.
  body.output_config = { effort: input.effort ?? "low" };
  // temperature с adaptive thinking часто отвергается — не шлём, если задан effort.
  if (input.temperature !== undefined && input.effort === undefined) {
    body.temperature = input.temperature;
  }
  return body;
}

export function parseTeamoRouterMessageText(json: unknown): string | null {
  if (!json || typeof json !== "object") {
    return null;
  }
  const content = (json as { content?: unknown }).content;
  if (!Array.isArray(content)) {
    return null;
  }
  const texts: string[] = [];
  for (const block of content) {
    if (!block || typeof block !== "object") {
      continue;
    }
    const row = block as { type?: unknown; text?: unknown };
    if (row.type === "text" && typeof row.text === "string" && row.text.trim()) {
      texts.push(row.text);
    }
  }
  const joined = texts.join("\n").trim();
  return joined.length > 0 ? joined : null;
}

export function parseTeamoRouterMessageUsage(json: unknown): {
  promptTokens: number | null;
  completionTokens: number | null;
} {
  if (!json || typeof json !== "object") {
    return { promptTokens: null, completionTokens: null };
  }
  const usage = (json as { usage?: unknown }).usage;
  if (!usage || typeof usage !== "object") {
    return { promptTokens: null, completionTokens: null };
  }
  const row = usage as { input_tokens?: unknown; output_tokens?: unknown };
  return {
    promptTokens: typeof row.input_tokens === "number" ? row.input_tokens : null,
    completionTokens: typeof row.output_tokens === "number" ? row.output_tokens : null,
  };
}

/** Краткий разбор ошибки TeamoRouter для логов и UI. */
export function parseTeamoRouterErrorSnippet(snippet: string): {
  hint: string;
  message: string;
} {
  try {
    const json = JSON.parse(snippet) as {
      error?: { type?: string; message?: string };
      trace_id?: string;
    };
    const type = json.error?.type?.trim() || "http_error";
    const message = json.error?.message?.trim() || snippet.slice(0, 240);
    const trace = json.trace_id ? ` trace_id=${json.trace_id}` : "";
    return { hint: type, message: `${message}${trace}` };
  } catch {
    return { hint: "http_error", message: snippet.slice(0, 240) || "LLM вернул ошибку HTTP" };
  }
}

export function teamoRouterFetch(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, init);
}
