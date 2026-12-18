import type {
  PositionFitRequirementResult,
  PositionFitScoreResult,
  PositionProfileV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";

export type PositionFitDutyDirectionRow = {
  index: number;
  title: string;
  items: ReadonlyArray<string>;
};

export type PositionFitDutyMatrixRow = {
  duties: string;
  needs: string;
  requirement: string;
};

export type PositionFitStatusCounters = {
  met: number;
  partial: number;
  not_met: number;
  unknown: number;
  /** Без справочных. */
  totalCounted: number;
};

function _statusPoints(status: PositionFitRequirementResult["status"]): number {
  if (status === "met") {
    return 1;
  }
  if (status === "partial") {
    return 0.5;
  }
  return 0;
}

/** Строка под плашкой вердикта (ТЗ 6.1). */
export function buildPositionFitCoverageLine(
  fit: PositionFitScoreResult,
  stopFactorTotal?: number
): string {
  const counted = fit.requirements.filter((row) => !row.reference_only);
  const total = counted.length;
  const evaluated = counted.filter((row) => row.status !== "unknown").length;
  const unknownPct = Math.round(fit.unknown_weight_share * 100);
  const stopTotal = stopFactorTotal ?? fit.stop_factors_triggered.length;
  const stopPart =
    stopTotal > 0
      ? ` · стоп-факторы: ${String(fit.stop_factors_triggered.length)} из ${String(stopTotal)}`
      : fit.stop_factors_triggered.length > 0
        ? ` · сработало стоп-факторов: ${String(fit.stop_factors_triggered.length)}`
        : "";
  return `Оценено ${String(evaluated)} из ${String(total)} требований · без данных ${String(unknownPct)}% веса${stopPart}`;
}

/** Счётчики статусов для полосы раздела 3 (без справочных). */
export function buildPositionFitStatusCounters(
  fit: PositionFitScoreResult
): PositionFitStatusCounters {
  const counted = fit.requirements.filter((row) => !row.reference_only);
  return {
    met: counted.filter((row) => row.status === "met").length,
    partial: counted.filter((row) => row.status === "partial").length,
    not_met: counted.filter((row) => row.status === "not_met").length,
    unknown: counted.filter((row) => row.status === "unknown").length,
    totalCounted: counted.length,
  };
}

/** Раздел 8 — как посчитан процент (ТЗ 6.1). */
export function buildPositionFitCalculationText(fit: PositionFitScoreResult): string {
  const scored = fit.requirements.filter((row) => row.status !== "unknown" && !row.reference_only);
  const totalWeight = scored.reduce((sum, row) => sum + row.weight, 0);
  const earned = scored.reduce((sum, row) => sum + row.weight * _statusPoints(row.status), 0);
  const percent =
    fit.fit_percent !== null
      ? `${String(fit.fit_percent)}%`
      : totalWeight > 0
        ? `${String(Math.round((earned / totalWeight) * 100))}%`
        : "—";
  return (
    "Процент соответствия считает только код: для каждого оценённого требования берётся вес и балл статуса " +
    "(выполнено = 1, частично = 0,5, не выполнено = 0). Формула: сумма (вес × балл) / сумма весов оценённых требований × 100%. " +
    `В этом расчёте: ${earned.toFixed(1)} / ${String(totalWeight)} → ${percent}. ` +
    "Вердикт задаётся порогами, обязательными требованиями и стоп-факторами; текст заключения ИИ цифры не меняет."
  );
}

/**
 * Направления работы по ДИ — отдельный список (раздел 2), без колонки требований.
 */
export function buildPositionFitDutyDirections(
  profile: PositionProfileV2
): PositionFitDutyDirectionRow[] {
  return (profile.duty_groups ?? []).map((group, index) => ({
    index: index + 1,
    title: group.title,
    items: group.items,
  }));
}

/**
 * @deprecated Используйте buildPositionFitDutyDirections + таблицу требований в разделе 3.
 */
export function buildPositionFitDutyMatrix(profile: PositionProfileV2): PositionFitDutyMatrixRow[] {
  return buildPositionFitDutyDirections(profile).map((row) => ({
    duties: `${row.title}: ${row.items.join("; ")}`,
    needs: "—",
    requirement: "—",
  }));
}

/** Подписи стоп-факторов для отчёта. */
export function buildPositionFitStopFactorLines(profile: PositionProfileV2): string[] {
  const byId = new Map((profile.stop_factors ?? []).map((row) => [row.id, row.label]));
  return (profile.stop_factors ?? []).map((row) => row.label || byId.get(row.id) || row.id);
}
