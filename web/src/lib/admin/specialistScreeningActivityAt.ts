import {
  formatMoscowDateTime,
  parseMoscowDateTimeLabel,
} from "@/lib/datetime/moscowTime";
import type { SpecialistScreeningReportJson } from "@/lib/specialistScreening/specialistScreeningReportTypes";

export type SpecialistScreeningActivity = {
  activityAt: Date;
  dateLabel: string;
};

/**
 * Дата для карточки/«Пройден»/имени файла: заключение ИИ → расчёт → createdAt.
 */
export function resolveSpecialistScreeningActivity(input: {
  createdAt: Date;
  report: SpecialistScreeningReportJson | null | unknown;
}): SpecialistScreeningActivity {
  const report =
    input.report !== null && typeof input.report === "object"
      ? (input.report as SpecialistScreeningReportJson)
      : null;
  const candidates = [report?.conclusionGeneratedAt, report?.computedAt];
  for (const raw of candidates) {
    if (typeof raw !== "string" || raw.trim().length === 0) {
      continue;
    }
    const fromLabel = parseMoscowDateTimeLabel(raw);
    if (fromLabel !== null) {
      return { activityAt: new Date(fromLabel), dateLabel: raw.trim() };
    }
    const fromIso = Date.parse(raw);
    if (!Number.isNaN(fromIso)) {
      return {
        activityAt: new Date(fromIso),
        dateLabel: formatMoscowDateTime(fromIso),
      };
    }
  }
  return {
    activityAt: input.createdAt,
    dateLabel: formatMoscowDateTime(input.createdAt),
  };
}
