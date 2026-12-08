const STORAGE_PREFIX = "adminFolderSelectedReportSession:";

/**
 * Читает выбранную в папке сессию отчёта (чтобы открывать все документы с одной даты).
 */
export function readFolderSelectedReportSessionId(folderKey: string): string | null {
  if (typeof window === "undefined" || folderKey.length === 0) {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(`${STORAGE_PREFIX}${folderKey}`);
    return raw && raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

/**
 * Сохраняет выбранную сессию отчёта для папки сотрудника.
 */
export function writeFolderSelectedReportSessionId(
  folderKey: string,
  sessionId: string
): void {
  if (typeof window === "undefined" || folderKey.length === 0 || sessionId.length === 0) {
    return;
  }
  try {
    window.sessionStorage.setItem(`${STORAGE_PREFIX}${folderKey}`, sessionId);
  } catch {
    /* private mode / quota */
  }
}

/**
 * Собирает URL папки с выбранной сессией.
 */
export function buildEmployeeFolderHref(folderKey: string, sessionId?: string | null): string {
  const base = `/admin/results/${encodeURIComponent(folderKey)}`;
  if (!sessionId || sessionId.length === 0 || sessionId === "folder") {
    return base;
  }
  const query = new URLSearchParams({ sessionId });
  return `${base}?${query.toString()}`;
}
