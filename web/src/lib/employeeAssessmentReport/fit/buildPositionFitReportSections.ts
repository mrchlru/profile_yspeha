import type {
  PositionFitRequirementResult,
  PositionFitScoreResult,
  PositionProfileV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";

export type PositionFitDutyMatrixRow = {
  duties: string;
  needs: string;
  requirement: string;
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
export function buildPositionFitCoverageLine(fit: PositionFitScoreResult): string {
  const total = fit.requirements.length;
  const evaluated = fit.requirements.filter((row) => row.status !== "unknown").length;
  const unknownPct = Math.round(fit.unknown_weight_share * 100);
  const stopPart =
    fit.stop_factors_triggered.length > 0
      ? ` · сработало стоп-факторов: ${String(fit.stop_factors_triggered.length)}`
      : "";
  return `Оценено ${String(evaluated)} из ${String(total)} · без данных ${String(unknownPct)}%${stopPart}`;
}

/** Раздел 8 — как посчитан процент (ТЗ 6.1). */
export function buildPositionFitCalculationText(fit: PositionFitScoreResult): string {
  const scored = fit.requirements.filter((row) => row.status !== "unknown");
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
    "Вердикт задаётся порогами и обязательными требованиями; текст заключения ИИ цифры не меняет."
  );
}

/** Таблица «Профиль должности» (раздел 2). */
export function buildPositionFitDutyMatrix(profile: PositionProfileV2): PositionFitDutyMatrixRow[] {
  const groupById = new Map((profile.duty_groups ?? []).map((group) => [group.id, group]));
  const rows: PositionFitDutyMatrixRow[] = [];
  for (const req of profile.requirements ?? []) {
    const refs = req.duty_refs ?? [];
    const needs = req.rationale?.trim() || req.label;
    if (refs.length === 0) {
      rows.push({
        duties: profile.goal?.trim() || "—",
        needs,
        requirement: req.label,
      });
      continue;
    }
    for (const ref of refs) {
      const group = groupById.get(ref);
      const duties = group
        ? `${group.title}: ${group.items.join("; ")}`
        : ref;
      rows.push({ duties, needs, requirement: req.label });
    }
  }
  return rows;
}

/** Подписи стоп-факторов для отчёта. */
export function buildPositionFitStopFactorLines(profile: PositionProfileV2): string[] {
  const byId = new Map((profile.stop_factors ?? []).map((row) => [row.id, row.label]));
  return (profile.stop_factors ?? []).map((row) => row.label || byId.get(row.id) || row.id);
}