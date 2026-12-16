import { qualityReportLabel } from "@/lib/employeeAssessmentReport/qualityDictionary";
import type { ScoreCard, ScoreCardScale, ScoreLevel } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

export type PositionFitBurnoutEmphasis = "alert" | "none";

export type PositionFitBurnoutRow = {
  label: string;
  value: string;
  levelLabel: string;
  emphasis: PositionFitBurnoutEmphasis;
};

const BURNOUT_EVIDENCE_IDS = [
  "rukavishnikov.PI",
  "rukavishnikov.LO",
  "rukavishnikov.PM",
  "rukavishnikov.IPV",
  "rukavishnikov.IZR",
  "maslach.EE",
  "maslach.DP",
  "maslach.PA",
  "stress.resilience",
] as const;

/**
 * Показатели выгорания и стресса для раздела 5 отчёта (ТЗ 6.1).
 */
export function buildPositionFitBurnoutRows(
  scorecards: ReadonlyArray<ScoreCard>
): PositionFitBurnoutRow[] {
  const rows: PositionFitBurnoutRow[] = [];
  for (const evidenceId of BURNOUT_EVIDENCE_IDS) {
    const scale = _findScale(scorecards, evidenceId);
    if (!scale) {
      continue;
    }
    rows.push({
      label: qualityReportLabel(evidenceId, scale.name),
      value: String(scale.raw),
      levelLabel: scale.level_label,
      emphasis: _burnoutEmphasis(scale),
    });
  }
  return rows;
}

function _findScale(
  scorecards: ReadonlyArray<ScoreCard>,
  evidenceId: string
): ScoreCardScale | null {
  for (const card of scorecards) {
    const scale = card.scales.find((row) => row.evidence_id === evidenceId);
    if (scale) {
      return scale;
    }
  }
  return null;
}

function _burnoutEmphasis(scale: ScoreCardScale): PositionFitBurnoutEmphasis {
  const level = String(scale.level) as ScoreLevel;
  if (scale.direction === "higher_is_worse") {
    if (level === "high" || level === "very_high") {
      return "alert";
    }
    return "none";
  }
  if (scale.evidence_id === "maslach.PA" || scale.direction === "higher_is_better") {
    if (level === "low" || level === "very_low") {
      return "alert";
    }
  }
  if (scale.evidence_id === "stress.resilience" && (level === "low" || level === "very_low")) {
    return "alert";
  }
  return "none";
}