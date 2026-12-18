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
  "rukavishnikov.IPV",
  "rukavishnikov.LO",
  "rukavishnikov.PI",
  "maslach.DP",
  "maslach.PA",
  "rukavishnikov.PM",
  "rukavishnikov.IZR",
  "stress.resilience",
  "sect.max",
  "risk.propensity",
] as const;

/**
 * Показатели выгорания и стресса для раздела 5 отчёта (ТЗ 6.1).
 * Maslach EE не дублируем, если уже есть PI — одно название «Эмоциональное истощение».
 */
export function buildPositionFitBurnoutRows(
  scorecards: ReadonlyArray<ScoreCard>
): PositionFitBurnoutRow[] {
  const hasPi = Boolean(_findScale(scorecards, "rukavishnikov.PI"));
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
  if (!hasPi) {
    const ee = _findScale(scorecards, "maslach.EE");
    if (ee) {
      rows.splice(
        Math.min(2, rows.length),
        0,
        {
          label: qualityReportLabel("maslach.EE", ee.name),
          value: String(ee.raw),
          levelLabel: ee.level_label,
          emphasis: _burnoutEmphasis(ee),
        }
      );
    }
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