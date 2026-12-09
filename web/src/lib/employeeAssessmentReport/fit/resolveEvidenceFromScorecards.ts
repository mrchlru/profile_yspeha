import type { ScoreCard, ScoreCardScale } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

export type ResolvedEvidence = {
  evidence_id: string;
  scale: ScoreCardScale | null;
  category: Record<string, unknown> | null;
  method_id: string;
};

/**
 * Ищет evidence в текущих ScoreCard (шкала или category).
 */
export function resolveEvidenceFromScorecards(
  scorecards: ReadonlyArray<ScoreCard>,
  evidenceId: string
): ResolvedEvidence | null {
  for (const card of scorecards) {
    const scale = card.scales.find((s) => s.evidence_id === evidenceId);
    if (scale) {
      return {
        evidence_id: evidenceId,
        scale,
        category: card.category,
        method_id: card.method_id,
      };
    }
    if (evidenceId.startsWith("gerchikov.") && card.method_id === "gerchikov_motivation") {
      return {
        evidence_id: evidenceId,
        scale: null,
        category: card.category,
        method_id: card.method_id,
      };
    }
  }
  return null;
}