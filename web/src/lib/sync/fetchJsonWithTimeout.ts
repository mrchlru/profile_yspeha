export type FetchJsonWithTimeoutKind = "network" | "timeout" | "http" | "ok";

export type FetchJsonWithTimeoutResult<T = unknown> = {
  ok: boolean;
  status: number;
  body: T | null;
  kind: FetchJsonWithTimeoutKind;
  rawText: string;
};

export type FetchJsonWithTimeoutOptions = {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  keepalive?: boolean;
};

const DEFAULT_TIMEOUT_MS = 30_000;
/** Лимит браузера на keepalive body ≈ 64 КБ; оставляем запас. */
export const KEEPALIVE_BODY_MAX_BYTES = 60 * 1024;

/**
 * fetch + AbortController + безопасный разбор JSON.
 */
export async function fetchJsonWithTimeout<T = unknown>(
  url: string,
  options: FetchJsonWithTimeoutOptions = {}
): Promise<FetchJsonWithTimeoutResult<T>> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "POST",
      headers: options.headers,
      body: options.body,
      signal: controller.signal,
      ...(options.keepalive === true ? { keepalive: true } : {}),
    });
  } catch (err) {
    clearTimeout(timer);
    const isAbort =
      err instanceof DOMException
        ? err.name === "AbortError"
        : err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      status: 0,
      body: null,
      kind: isAbort ? "timeout" : "network",
      rawText: "",
    };
  }
  clearTimeout(timer);

  const rawText = await response.text();
  let body: T | null = null;
  if (rawText.length > 0) {
    try {
      body = JSON.parse(rawText) as T;
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      body,
      kind: "http",
      rawText,
    };
  }

  return {
    ok: true,
    status: response.status,
    body,
    kind: "ok",
    rawText,
  };
}

/**
 * keepalive только если тело не превышает лимит браузера.
 */
export function shouldUseKeepalive(bodyJson: string): boolean {
  return typeof TextEncoder !== "undefined"
    ? new TextEncoder().encode(bodyJson).length < KEEPALIVE_BODY_MAX_BYTES
    : bodyJson.length < KEEPALIVE_BODY_MAX_BYTES;
}
