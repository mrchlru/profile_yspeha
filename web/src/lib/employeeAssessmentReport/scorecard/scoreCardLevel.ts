import type { RukavishnikovBandLevel } from "@/lib/audit/report/keys/auditScoringKeys";
import type { ScoreDirection, ScoreLevel } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

/**
 * Переводит уровень Рукавишникова в унифицированный ScoreCard.level.
 */
export function rukavishnikovBandToScoreLevel(band: RukavishnikovBandLevel): ScoreLevel {
  if (band === "extremely_low") {
    return "very_low";
  }
  if (band === "low") {
    return "low";
  }
  if (band === "mid") {
    return "medium";
  }
  if (band === "high") {
    return "high";
  }
  return "very_high";
}

/**
 * Возвращает norm_band для строки таблицы норм.
 */
export function formatNormBand(min: number, max: number | null): string {
  if (max === null) {
    return `${min} и выше`;
  }
  return `${min}–${max}`;
}

/** Направление шкалы Рукавишникова по id. */
export function rukavishnikovScaleDirection(
  scaleId: "pi" | "lo" | "pm" | "ipv" | "worker_load"
): ScoreDirection {
  if (scaleId === "pm") {
    return "higher_is_better";
  }
  if (scaleId === "worker_load") {
    return "higher_is_worse";
  }
  return "higher_is_worse";
}