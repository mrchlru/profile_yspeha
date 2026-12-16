import { computeProfSbScore } from "@/lib/profSb/computeProfSbScore";
import { mapStep4ToProfSbInput } from "@/lib/profSb/mapStep4ToProfSbInput";
import {
  buildProfSbScoreSnapshot,
  type ProfSbScoreSnapshot,
} from "@/lib/profSb/profSbScoreTypes";
import type { Step4Data } from "@/lib/step4/step4Types";

/**
 * Считает «Проф СБ» по анкете step-4 и дате заполнения.
 */
export function computeProfSbScoreFromStep4(
  step4: Step4Data,
  filledAt: Date
): ProfSbScoreSnapshot {
  const input = mapStep4ToProfSbInput(step4, filledAt);
  const result = computeProfSbScore(input);
  return buildProfSbScoreSnapshot(result, filledAt);
}