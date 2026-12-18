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
  const codes = readCategoryCodesForEvidence(resolved, evidenceId, rank);
  return codes[0] ?? null;
}

/**
 * Все коды выбранного ранга (ничьи: несколько ведущих / несколько вторых).
 */
export function readCategoryCodesForEvidence(
  resolved: ResolvedEvidence,
  evidenceId: string,
  rank: "primary" | "secondary"
): string[] {
  const category = resolved.category;
  if (!category) {
    return [];
  }
  if (evidenceId.startsWith("gerchikov.")) {
    if (rank === "primary") {
      const list = category.primaries;
      if (Array.isArray(list) && list.length > 0) {
        return list.map((row) => String(row).trim()).filter(Boolean);
      }
      const raw = category.primary;
      return raw === null || raw === undefined ? [] : [String(raw).trim()].filter(Boolean);
    }
    const list = category.secondaries;
    if (Array.isArray(list) && list.length > 0) {
      return list.map((row) => String(row).trim()).filter(Boolean);
    }
    const raw = category.secondary;
    return raw === null || raw === undefined ? [] : [String(raw).trim()].filter(Boolean);
  }
  if (evidenceId === "thomas.dominant") {
    if (rank === "primary") {
      const list = category.dominants;
      if (Array.isArray(list) && list.length > 0) {
        return list.map((row) => String(row).trim()).filter(Boolean);
      }
      const raw = category.dominant;
      return raw === null || raw === undefined ? [] : [String(raw).trim()].filter(Boolean);
    }
    const list = category.secondaries;
    if (Array.isArray(list) && list.length > 0) {
      return list.map((row) => String(row).trim()).filter(Boolean);
    }
    return [];
  }
  if (evidenceId === "keirsey.type") {
    const raw = category.type ?? category.keirsey_type ?? category.code;
    return raw === null || raw === undefined ? [] : [String(raw).trim()].filter(Boolean);
  }
  return [];
}