import type { ScoreCard, ScoreCardScale } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";
import type { ProfSbScoreSnapshot } from "@/lib/profSb/profSbScoreTypes";

/**
 * ScoreCard методики «Проф СБ» по сохранённому снимку.
 */
export function buildProfSbMethodScoreCard(input: {
  sessionId: string;
  completedAt: string;
  snapshot: ProfSbScoreSnapshot;
}): ScoreCard {
  const { snapshot } = input;
  const qualityFlags: string[] =
    snapshot.missing.length > 0
      ? [`incomplete: ${snapshot.missing.slice(0, 12).join(", ")}`]
      : [];

  const scales: ScoreCardScale[] = [
    _scale("profsb.total", "Биографическая оценка: общая", snapshot.profSb, "higher_is_better"),
    _scale(
      "profsb.total_job",
      "Биографическая оценка без «Окружения»",
      snapshot.profSbTotalJob,
      "higher_is_better"
    ),
    _scale("profsb.education", "Биографическая оценка: образование", snapshot.education, "higher_is_better"),
    _scale(
      "profsb.environment",
      "Биографическая оценка: окружение (справочно)",
      snapshot.environment,
      "neutral"
    ),
    _scale("profsb.experience", "Биографическая оценка: опыт", snapshot.experience, "higher_is_better"),
  ];

  return {
    method_id: "prof_sb",
    method_name: "Проф СБ",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: snapshot.missing.length > 0 ? "incomplete" : "ok",
    answered: snapshot.missing.length === 0 ? 1 : 0,
    expected: 1,
    scales,
    category: null,
    quality_flags: qualityFlags,
  };
}

function _scale(
  evidenceId: string,
  name: string,
  raw: number,
  direction: ScoreCardScale["direction"]
): ScoreCardScale {
  return {
    scale_id: evidenceId.split(".").pop() ?? evidenceId,
    name,
    raw,
    level: "category",
    level_label: raw.toFixed(2),
    norm_band: null,
    direction,
    evidence_id: evidenceId,
  };
}