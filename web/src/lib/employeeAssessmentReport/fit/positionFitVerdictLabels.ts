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