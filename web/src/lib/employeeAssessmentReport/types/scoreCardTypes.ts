/**
 * ScoreCard — единый формат результата методики (ТЗ §4).
 * Баллы и уровни заполняет только код; ИИ их не пересчитывает.
 */

export type ScoreCardStatus = "ok" | "missing" | "incomplete" | "invalid";

export type ScoreLevel =
  | "very_low"
  | "low"
  | "medium"
  | "high"
  | "very_high"
  | "category";

export type ScoreDirection = "higher_is_better" | "higher_is_worse" | "neutral";

export type ScoreCardScale = {
  scale_id: string;
  name: string;
  raw: number;
  level: ScoreLevel | string;
  level_label: string;
  norm_band: string | null;
  direction: ScoreDirection;
  evidence_id: string;
};

export type ScoreCard = {
  method_id: string;
  method_name: string;
  session_id: string;
  completed_at: string;
  status: ScoreCardStatus;
  answered: number;
  expected: number;
  scales: ReadonlyArray<ScoreCardScale>;
  category: Record<string, unknown> | null;
  quality_flags: ReadonlyArray<string>;
};