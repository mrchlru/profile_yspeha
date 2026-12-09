import {
  ASSESSMENT_METHOD_REGISTRY,
  type AssessmentMethodId,
} from "@/lib/employeeAssessmentReport/scorecard/methodsRegistry";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

/**
 * Методики реестра без валидного замера в current ScoreCard.
 */
export function resolveMissingMethods(current: ReadonlyArray<ScoreCard>): AssessmentMethodId[] {
  const okMethods = new Set(
    current.filter((c) => c.status === "ok").map((c) => c.method_id as AssessmentMethodId)
  );
  return ASSESSMENT_METHOD_REGISTRY.map((m) => m.method_id).filter((id) => !okMethods.has(id));
}