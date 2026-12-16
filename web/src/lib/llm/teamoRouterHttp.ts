import type { BuildOpenAiChatRequestBodyInput } from "@/lib/ai/openaiHttp";
import { buildOpenAiChatRequestBody } from "@/lib/ai/openaiHttp";

/**
 * HTTP-клиент TeamoRouter (OpenAI-совместимый Chat Completions).
 * Ключ только на сервере: TEAMOROUTER_API_KEY.
 * Docs: https://teamorouter.com/docs/api-integration
 */

export function normalizeTeamoRouterBaseUrl(): string {
  const raw = process.env.TEAMOROUTER_BASE_URL?.trim() || "https://api.teamorouter.com/v1";
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withScheme.replace(/\/$/, "");
}

/** POST …/chat/completions (база уже с `/v1`). */
export function teamoRouterChatCompletionsUrl(): string {
  const base = normalizeTeamoRouterBaseUrl();
  if (base.endsWith("/v1")) {
    return `${base}/chat/completions`;
  }
  return `${base}/v1/chat/completions`;
}

export type BuildTeamoRouterChatRequestBodyInput = BuildOpenAiChatRequestBodyInput;

/** Тело Chat Completions для Claude через TeamoRouter. */
export function buildTeamoRouterChatRequestBody(
  input: BuildTeamoRouterChatRequestBodyInput
): Record<string, unknown> {
  return buildOpenAiChatRequestBody({
    ...input,
    temperature: input.temperature ?? 0.2,
  });
}

export function teamoRouterRequestHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
}

export function teamoRouterFetch(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, init);
}
