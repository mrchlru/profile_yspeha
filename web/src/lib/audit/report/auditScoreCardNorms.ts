import type {
  SchubertScores,
  StrelyauScores,
} from "@/lib/audit/report/computeAuditMethodologyScores";
import type { ScoreLevel } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

export type AuditedScaleLevel = {
  level: ScoreLevel;
  level_label: string;
};

/** IQ (CFIT): пороги для ScoreCard и заключения о должности (ТЗ этап 0). */
export function cfitIqToAuditedLevel(iq: number): AuditedScaleLevel {
  if (iq < 70) {
    return { level: "very_low", level_label: "Очень низкий (ниже 70)" };
  }
  if (iq < 85) {
    return { level: "low", level_label: "Низкий (70–84)" };
  }
  if (iq <= 115) {
    return { level: "medium", level_label: "Средний (85–115)" };
  }
  if (iq <= 130) {
    return { level: "high", level_label: "Высокий (116–130)" };
  }
  return { level: "very_high", level_label: "Очень высокий (свыше 130)" };
}

/** Стили Роу: балл из 20 → уровень (ТЗ этап 0). */
export function roweStyleCountToAuditedLevel(count: number): AuditedScaleLevel {
  if (count <= 4) {
    return { level: "very_low", level_label: "Очень низкий" };
  }
  if (count <= 7) {
    return { level: "low", level_label: "Низкий" };
  }
  if (count <= 12) {
    return { level: "medium", level_label: "Средний" };
  }
  if (count <= 16) {
    return { level: "high", level_label: "Высокий" };
  }
  return { level: "very_high", level_label: "Очень высокий" };
}

/** Ответственность: доля интернальных ответов Роттера (из 23). */
export function responsibilityLevelFromRotterInternal(internal: number): AuditedScaleLevel {
  if (internal >= 16) {
    return { level: "high", level_label: "Высокая ответственность (интернальный локус)" };
  }
  if (internal >= 12) {
    return { level: "medium", level_label: "Средняя ответственность" };
  }
  if (internal >= 8) {
    return { level: "low", level_label: "Низкая ответственность" };
  }
  return { level: "very_low", level_label: "Очень низкая ответственность" };
}

/**
 * Стрессоустойчивость: инверсия суммы типа А/Б (ТЗ: граница типов на 20, без среднего уровня).
 */
export function stressResilienceFromTypeASum(sum: number): AuditedScaleLevel {
  if (sum <= 9) {
    return { level: "very_high", level_label: "Очень высокая стрессоустойчивость" };
  }
  if (sum <= 19) {
    return { level: "high", level_label: "Высокая стрессоустойчивость" };
  }
  if (sum <= 30) {
    return { level: "low", level_label: "Ниже среднего" };
  }
  return { level: "very_low", level_label: "Очень низкая стрессоустойчивость" };
}

/** Склонность к риску по сумме Шуберта (уровень из интерпретации методики). */
export function riskPropensityFromSchubert(scores: SchubertScores): AuditedScaleLevel | null {
  if (scores.sum === null || scores.level === null) {
    return null;
  }
  if (scores.level === "low") {
    return { level: "low", level_label: scores.bandLabel ?? "Низкая склонность к риску" };
  }
  if (scores.level === "high") {
    return { level: "high", level_label: scores.bandLabel ?? "Высокая склонность к риску" };
  }
  return { level: "medium", level_label: scores.bandLabel ?? "Средняя склонность к риску" };
}

/** Адаптивность (Стреляу) → уровень ScoreCard. */
export function strelyauToAuditedLevel(scores: StrelyauScores): AuditedScaleLevel | null {
  if (scores.level === null || scores.bandLabel === null) {
    return null;
  }
  const map: Record<NonNullable<StrelyauScores["level"]>, ScoreLevel> = {
    low: "very_low",
    below_avg: "low",
    mid: "medium",
    above_avg: "high",
    high: "very_high",
  };
  return {
    level: map[scores.level],
    level_label: scores.bandLabel,
  };
}