import type { BuildOpenAiChatRequestBodyInput, OpenAiChatMessage } from "@/lib/ai/openaiHttp";
import { buildOpenAiChatRequestBody } from "@/lib/ai/openaiHttp";

/**
 * HTTP-клиент OpenRouter (OpenAI-совместимый Chat Completions) для Claude и др.
 * Ключ только на сервере: OPENROUTER_API_KEY.
 */

export function normalizeOpenRouterBaseUrl(): string {
  const raw = process.env.OPENROUTER_BASE_URL?.trim() || "https://openrouter.ai/api";
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withScheme.replace(/\/$/, "");
}

export function openRouterChatCompletionsUrl(): string {
  return `${normalizeOpenRouterBaseUrl()}/v1/chat/completions`;
}

export type BuildOpenRouterChatRequestBodyInput = BuildOpenAiChatRequestBodyInput;

/**
 * Тело POST /v1/chat/completions на OpenRouter.
 * Для Claude через OpenRouter используем тот же формат, что и OpenAI (json_schema / json_object).
 */
export function buildOpenRouterChatRequestBody(
  input: BuildOpenRouterChatRequestBodyInput
): Record<string, unknown> {
  return buildOpenAiChatRequestBody({
    ...input,
    temperature: input.temperature ?? 0.2,
  });
}

export function openRouterRequestHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  const site = process.env.OPENROUTER_HTTP_REFERER?.trim();
  const title = process.env.OPENROUTER_APP_NAME?.trim() || "Профиль успеха";
  if (site) {
    headers["HTTP-Referer"] = site;
  }
  if (title) {
    headers["X-Title"] = title;
  }
  return headers;
}

export function openRouterFetch(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, init);
}