import type { PositionFitScoreResult, PositionProfileV1 } from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";

export type EmployeeAssessmentFitBResult =
  | {
      ok: true;
      fit_score: PositionFitScoreResult;
      /** Вызов B (LLM) — после появления утверждённых профилей. */
      llm_comment: null;
    }
  | { ok: false; reason: "profiles_not_ready" | "profile_not_found" };

/**
 * Задел вызова B: сейчас только детерминированный fit; LLM — когда появятся профили в проде.
 */
export function prepareEmployeeAssessmentFitB(input: {
  profile: PositionProfileV1 | null;
  fit_score: PositionFitScoreResult;
}): EmployeeAssessmentFitBResult {
  if (!input.profile) {
    return { ok: false, reason: "profile_not_found" };
  }
  return {
    ok: true,
    fit_score: input.fit_score,
    llm_comment: null,
  };
}