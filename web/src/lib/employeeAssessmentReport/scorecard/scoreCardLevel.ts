import {
  RUKAVISHNIKOV_BANDS,
  type RukavishnikovBandLevel,
  type RukavishnikovScaleId,
} from "@/lib/audit/report/keys/auditScoringKeys";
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
/** Строка таблицы норм Рукавишникова по уровню полосы. */
export function rukavishnikovBandNormRow(
  scaleId: RukavishnikovScaleId,
  band: RukavishnikovBandLevel
): { min: number; max: number | null; label: string } | null {
  const bands = RUKAVISHNIKOV_BANDS[scaleId];
  const index =
    band === "extremely_low"
      ? 0
      : band === "low"
        ? 1
        : band === "mid"
          ? 2
          : band === "high"
            ? 3
            : 4;
  return bands[index] ?? null;
}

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