import { parseMoscowDateTimeLabel } from "@/lib/datetime/moscowTime";

/**
 * Достаёт момент формирования отчёта из JSON `audit_report`.
 * Сначала `generatedAt` (подпись МСК или ISO), иначе `null`.
 */
export function extractAuditReportGeneratedAtMs(auditReport: unknown): number | null {
  if (typeof auditReport !== "object" || auditReport === null) {
    return null;
  }
  const generatedAt = (auditReport as { generatedAt?: unknown }).generatedAt;
  if (typeof generatedAt !== "string" || generatedAt.trim().length === 0) {
    return null;
  }
  const fromLabel = parseMoscowDateTimeLabel(generatedAt);
  if (fromLabel !== null) {
    return fromLabel;
  }
  const fromIso = Date.parse(generatedAt);
  return Number.isNaN(fromIso) ? null : fromIso;
}

/**
 * Возвращает ISO-момент для сортировки/подписи сессии: generatedAt отчёта или createdAt.
 */
export function resolveAuditSessionActivityIso(input: {
  createdAt: Date;
  auditReport: unknown;
}): { activityAt: Date; labelDate: Date | string } {
  const generatedMs = extractAuditReportGeneratedAtMs(input.auditReport);
  if (generatedMs !== null) {
    const generatedAtRaw =
      typeof input.auditReport === "object" &&
      input.auditReport !== null &&
      typeof (input.auditReport as { generatedAt?: unknown }).generatedAt === "string"
        ? (input.auditReport as { generatedAt: string }).generatedAt
        : null;
    return {
      activityAt: new Date(generatedMs),
      labelDate: generatedAtRaw ?? new Date(generatedMs),
    };
  }
  return {
    activityAt: input.createdAt,
    labelDate: input.createdAt,
  };
}

/**
 * Есть ли сохранённый JSON отчёта (не null/DbNull).
 */
export function auditSubmissionHasReport(auditReport: unknown): boolean {
  return auditReport !== null && auditReport !== undefined;
}
