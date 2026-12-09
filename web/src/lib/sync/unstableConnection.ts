import {
  fetchJsonWithTimeout,
  shouldUseKeepalive,
} from "@/lib/sync/fetchJsonWithTimeout";

export const UNSTABLE_CONNECTION_MESSAGE =
  "Интернет-соединение нестабильно. Проверьте подключение к сети и попробуйте снова.";

/** Ошибка сети, таймаута или 5xx. */
export class UnstableConnectionError extends Error {
  constructor(message: string = UNSTABLE_CONNECTION_MESSAGE) {
    super(message);
    this.name = "UnstableConnectionError";
  }
}

/** Сервер отклонил запрос (4xx, кроме сетевых/5xx). */
export class ServerRejectedError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(input: { status: number; code?: string | null; message: string }) {
    super(input.message);
    this.name = "ServerRejectedError";
    this.status = input.status;
    this.code = input.code ?? null;
  }
}

/**
 * Проверяет флаг браузера «в сети» перед отправкой ответов.
 */
export function assertBrowserOnline(): void {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new UnstableConnectionError();
  }
}

export type PostJsonRequireOnlineOptions = {
  /** Для финального submit — keepalive при теле < 60 КБ. */
  keepalive?: boolean;
  timeoutMs?: number;
};

/**
 * POST JSON: без офлайн-очереди; сеть/таймаут/5xx → UnstableConnectionError;
 * 4xx → ServerRejectedError.
 */
export async function postJsonRequireOnline(
  url: string,
  body: unknown,
  options: PostJsonRequireOnlineOptions = {}
): Promise<void> {
  assertBrowserOnline();
  const bodyJson = JSON.stringify(body);
  const keepalive =
    options.keepalive === true ? shouldUseKeepalive(bodyJson) : false;

  const result = await fetchJsonWithTimeout<{
    ok?: boolean;
    error?: string;
    code?: string;
  }>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: bodyJson,
    timeoutMs: options.timeoutMs,
    keepalive,
  });

  if (result.kind === "network" || result.kind === "timeout") {
    throw new UnstableConnectionError();
  }

  if (result.kind === "http") {
    if (result.status >= 500) {
      throw new UnstableConnectionError();
    }
    const message =
      typeof result.body?.error === "string" && result.body.error.length > 0
        ? result.body.error
        : UNSTABLE_CONNECTION_MESSAGE;
    throw new ServerRejectedError({
      status: result.status,
      code: typeof result.body?.code === "string" ? result.body.code : null,
      message,
    });
  }

  const payload = result.body;
  if (payload && payload.ok === false) {
    throw new ServerRejectedError({
      status: result.status,
      code: typeof payload.code === "string" ? payload.code : null,
      message:
        typeof payload.error === "string" && payload.error.length > 0
          ? payload.error
          : UNSTABLE_CONNECTION_MESSAGE,
    });
  }
  if (
    payload &&
    payload.ok !== true &&
    typeof payload.error === "string" &&
    payload.error.length > 0
  ) {
    throw new ServerRejectedError({
      status: result.status,
      code: typeof payload.code === "string" ? payload.code : null,
      message: payload.error,
    });
  }
}
