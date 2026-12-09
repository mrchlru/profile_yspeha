import type { ScoreCardScale, ScoreDirection } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

const LEVEL_ORDER = ["very_low", "low", "medium", "high", "very_high"] as const;

/**
 * Уровень шкалы → благоприятность −2…+2 с учётом direction.
 */
export function scoreLevelToFavorability(
  level: string,
  direction: ScoreDirection
): number | null {
  const idx = LEVEL_ORDER.indexOf(level as (typeof LEVEL_ORDER)[number]);
  if (idx < 0) {
    return null;
  }
  const centered = idx - 2;
  if (direction === "higher_is_worse") {
    return -centered;
  }
  if (direction === "higher_is_better") {
    return centered;
  }
  return centered;
}

/**
 * Благоприятность для шкалы ScoreCard.
 */
export function scaleToFavorability(scale: ScoreCardScale): number | null {
  return scoreLevelToFavorability(String(scale.level), scale.direction);
}