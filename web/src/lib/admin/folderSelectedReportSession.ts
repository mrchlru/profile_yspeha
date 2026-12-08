export type FolderReportSessionSource = "screening" | "audit";

export type FolderSelectedReportSessionRef = {
  sessionId: string;
  source: FolderReportSessionSource;
};

const STORAGE_PREFIX = "adminFolderSelectedReportSession:";

/**
 * Собирает стабильный ключ выбора: source+sessionId.
 * Нужен, потому что audit и screening могут иметь один и тот же sessionId.
 */
export function buildFolderReportSessionKey(
  source: string,
  sessionId: string
): string {
  return `${source}::${sessionId}`;
}

/**
 * Парсит ключ `source::sessionId` или legacy-значение из одного sessionId.
 */
export function parseFolderReportSessionKey(
  raw: string | null | undefined
): FolderSelectedReportSessionRef | null {
  if (!raw || raw.trim().length === 0) {
    return null;
  }
  const value = raw.trim();
  const sep = value.indexOf("::");
  if (sep > 0) {
    const source = value.slice(0, sep);
    const sessionId = value.slice(sep + 2);
    if (_isReportSource(source) && sessionId.length > 0) {
      return { source, sessionId };
    }
    return null;
  }
  if (value === "folder") {
    return null;
  }
  return { source: "audit", sessionId: value };
}

/**
 * Читает выбранную в папке сессию отчёта.
 */
export function readFolderSelectedReportSession(
  folderKey: string
): FolderSelectedReportSessionRef | null {
  if (typeof window === "undefined" || folderKey.length === 0) {
    return null;
  }
  try {
    return parseFolderReportSessionKey(
      window.sessionStorage.getItem(`${STORAGE_PREFIX}${folderKey}`)
    );
  } catch {
    return null;
  }
}

/** @deprecated Используйте readFolderSelectedReportSession. */
export function readFolderSelectedReportSessionId(folderKey: string): string | null {
  return readFolderSelectedReportSession(folderKey)?.sessionId ?? null;
}

/**
 * Сохраняет выбранную сессию отчёта для папки сотрудника.
 */
export function writeFolderSelectedReportSession(
  folderKey: string,
  ref: FolderSelectedReportSessionRef
): void {
  if (
    typeof window === "undefined" ||
    folderKey.length === 0 ||
    ref.sessionId.length === 0
  ) {
    return;
  }
  try {
    window.sessionStorage.setItem(
      `${STORAGE_PREFIX}${folderKey}`,
      buildFolderReportSessionKey(ref.source, ref.sessionId)
    );
  } catch {
    /* private mode / quota */
  }
}

/** @deprecated Используйте writeFolderSelectedReportSession. */
export function writeFolderSelectedReportSessionId(
  folderKey: string,
  sessionId: string
): void {
  writeFolderSelectedReportSession(folderKey, { source: "audit", sessionId });
}

/**
 * Собирает URL папки с выбранной сессией.
 */
export function buildEmployeeFolderHref(
  folderKey: string,
  ref?: FolderSelectedReportSessionRef | string | null
): string {
  const base = `/admin/results/${encodeURIComponent(folderKey)}`;
  const parsed =
    typeof ref === "string" ? parseFolderReportSessionKey(ref) : ref ?? null;
  if (!parsed || parsed.sessionId.length === 0 || parsed.sessionId === "folder") {
    return base;
  }
  const query = new URLSearchParams({
    sessionId: parsed.sessionId,
    sessionSource: parsed.source,
  });
  return `${base}?${query.toString()}`;
}

function _isReportSource(value: string): value is FolderReportSessionSource {
  return value === "screening" || value === "audit";
}
