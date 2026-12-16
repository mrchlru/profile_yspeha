import { qualityReportLabel } from "@/lib/employeeAssessmentReport/qualityDictionary";
import type { ScoreCard, ScoreCardScale } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

/**
 * Добавляет производную шкалу IQ + Проф СБ, если есть оба исходных показателя.
 */
export function appendDerivedIqProfSbScorecards(
  cards: ReadonlyArray<ScoreCard>
): ScoreCard[] {
  const iq = _findScale(cards, "cfit.iq");
  const prof = _findScale(cards, "profsb.total_job") ?? _findScale(cards, "profsb.total");
  if (!iq || !prof) {
    return [...cards];
  }
  const sum = Number(iq.scale.raw) + Number(prof.scale.raw);
  if (!Number.isFinite(sum)) {
    return [...cards];
  }
  const scale: ScoreCardScale = {
    scale_id: "iq_plus_profsb",
    name: qualityReportLabel("derived.iq_plus_profsb"),
    raw: sum,
    level: "category",
    level_label: sum.toFixed(1),
    norm_band: null,
    direction: "higher_is_better",
    evidence_id: "derived.iq_plus_profsb",
  };
  const derivedCard: ScoreCard = {
    method_id: "derived_metrics",
    method_name: "Производные показатели",
    session_id: iq.card.session_id,
    completed_at: iq.card.completed_at,
    status: "ok",
    answered: 1,
    expected: 1,
    scales: [scale],
    category: null,
    quality_flags: [],
  };
  return [...cards, derivedCard];
}

function _findScale(
  cards: ReadonlyArray<ScoreCard>,
  evidenceId: string
): { scale: ScoreCardScale; card: ScoreCard } | null {
  for (const card of cards) {
    const scale = card.scales.find((row) => row.evidence_id === evidenceId);
    if (scale) {
      return { scale, card };
    }
  }
  return null;
}