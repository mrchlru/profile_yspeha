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
    if (evidenceId === "thomas.dominant" && card.method_id === "thomas_kilmann") {
      return {
        evidence_id: evidenceId,
        scale: null,
        category: card.category,
        method_id: card.method_id,
      };
    }
    if (evidenceId === "keirsey.type" && card.method_id === "keirsey_temperament") {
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

/** Код категории для `in` / `not_in` (мотивация, конфликт, психотип). */
export function readCategoryCodeForEvidence(
  resolved: ResolvedEvidence,
  evidenceId: string,
  rank: "primary" | "secondary"
): string | null {
  const category = resolved.category;
  if (!category) {
    return null;
  }
  if (evidenceId.startsWith("gerchikov.")) {
    const key = rank === "primary" ? "primary" : "secondary";
    const raw = category[key];
    return raw === null || raw === undefined ? null : String(raw).trim();
  }
  if (evidenceId === "thomas.dominant") {
    const raw = category.dominant;
    return raw === null || raw === undefined ? null : String(raw).trim();
  }
  if (evidenceId === "keirsey.type") {
    const raw = category.type ?? category.keirsey_type ?? category.code;
    return raw === null || raw === undefined ? null : String(raw).trim();
  }
  return null;
}