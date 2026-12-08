import { z } from "zod";

const serviceAccountSchema = z.object({
  type: z.literal("service_account"),
  project_id: z.string().min(1),
  private_key_id: z.string().min(1),
  private_key: z.string().min(1),
  client_email: z.string().email(),
  client_id: z.string().min(1),
  auth_uri: z.string().url(),
  token_uri: z.string().url(),
  auth_provider_x509_cert_url: z.string().url(),
  client_x509_cert_url: z.string().url(),
  universe_domain: z.string().optional(),
});

export type GoogleServiceAccountCredentials = z.infer<typeof serviceAccountSchema>;

export type GoogleSheetsConfig = {
  spreadsheetId: string;
  credentials: GoogleServiceAccountCredentials;
};

/**
 * Читает JSON сервисного аккаунта из `GOOGLE_SERVICE_ACCOUNT_JSON`.
 * На Railway ключ обычно кладут одной строкой; переносы в `private_key` могут быть экранированы как `\\n`.
 * Дополнительно переживает BOM, внешние кавычки и двойное JSON-кодирование.
 */
export function parseGoogleServiceAccountJson(raw: string): GoogleServiceAccountCredentials {
  const trimmed = raw.replace(/^\uFEFF/, "").trim();
  const parsed = _parseJsonLoose(trimmed);
  const result = serviceAccountSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON: некорректный формат сервисного аккаунта");
  }
  return {
    ...result.data,
    private_key: result.data.private_key.replace(/\\n/g, "\n"),
  };
}

/**
 * Возвращает конфиг Google Sheets или `null`, если интеграция не настроена.
 */
export function readGoogleSheetsConfigFromEnv(): GoogleSheetsConfig | null {
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim();
  const serviceAccountJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!spreadsheetId || !serviceAccountJson) {
    return null;
  }
  return {
    spreadsheetId,
    credentials: parseGoogleServiceAccountJson(serviceAccountJson),
  };
}

/**
 * То же, что `readGoogleSheetsConfigFromEnv`, но бросает ошибку при отсутствии переменных.
 */
export function requireGoogleSheetsConfigFromEnv(): GoogleSheetsConfig {
  const config = readGoogleSheetsConfigFromEnv();
  if (config === null) {
    throw new Error(
      "Google Sheets не настроен: задайте GOOGLE_SHEETS_SPREADSHEET_ID и GOOGLE_SERVICE_ACCOUNT_JSON"
    );
  }
  return config;
}

function _parseJsonLoose(raw: string): unknown {
  let candidate = raw.trim();

  // Одинарные кавычки вокруг всего JSON — частый косяк ручной вставки в env.
  if (candidate.startsWith("'") && candidate.endsWith("'")) {
    candidate = candidate.slice(1, -1).trim();
  }

  let value: unknown;
  try {
    value = JSON.parse(candidate) as unknown;
  } catch (firstError: unknown) {
    // Иногда env хранит JSON с реальными переносами внутри private_key.
    const normalized = candidate.replace(/\r\n/g, "\\n").replace(/\n/g, "\\n");
    try {
      value = JSON.parse(normalized) as unknown;
    } catch {
      throw firstError;
    }
  }

  // Двойное кодирование: JSON-строка, внутри которой лежит JSON-объект.
  if (typeof value === "string") {
    const nested = value.trim();
    if (nested.startsWith("{") || nested.startsWith("[")) {
      return JSON.parse(nested) as unknown;
    }
  }
  return value;
}
