import type { PositionFitVerdict } from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";

const VERDICT_RU: Record<PositionFitVerdict, string> = {
  fits: "Подходит",
  fits_with_conditions: "Подходит с условиями",
  does_not_fit: "Не подходит",
  insufficient_data: "Мало данных",
};

/** Русская подпись вердикта для отчёта. */
export function positionFitVerdictLabelRu(verdict: string): string {
  return VERDICT_RU[verdict as PositionFitVerdict] ?? verdict;
}

const REQUIREMENT_STATUS_RU: Record<string, string> = {
  met: "Выполнено",
  partial: "Частично",
  not_met: "Не выполнено",
  unknown: "Нет данных",
};

/** Подпись статуса требования. */
export function positionFitRequirementStatusRu(status: string): string {
  return REQUIREMENT_STATUS_RU[status] ?? status;
}

const VERDICT_HEX: Record<PositionFitVerdict, string> = {
  fits: "0aac23",
  fits_with_conditions: "B4531F",
  does_not_fit: "dc3c3d",
  insufficient_data: "6b7280",
};

/** Цвет подписи вердикта в PDF/Word (ТЗ 6.3). */
export function positionFitVerdictColorHex(verdict: string): string {
  return VERDICT_HEX[verdict as PositionFitVerdict] ?? "1F3A5F";
}