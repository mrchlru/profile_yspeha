import type {
  PositionProfileV1,
  PositionProfileV2,
  PositionRequirement,
  PositionStopFactor,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { ensureBaseStopFactors } from "@/lib/positionProfiles/positionProfileDefaults";

/**
 * Адаптер для движка fit (пока на V1-типах).
 */
export function positionProfileV2ToV1(profile: PositionProfileV2): PositionProfileV1 {
  const enriched = ensureBaseStopFactors(profile);
  const key_tasks = enriched.duty_groups.flatMap((g) => g.items);
  const requirements: PositionRequirement[] = [];
  for (const req of enriched.requirements) {
    if (!req.evidence) {
      continue;
    }
    const op =
      req.op === "raw_gte" || req.op === "gte"
        ? "level_gte"
        : req.op === "raw_lte"
          ? "level_lte"
          : req.op === "level_lte"
            ? "level_lte"
            : req.op === "eq"
              ? "eq"
              : "level_gte";
    const value: string =
      typeof req.value === "number"
        ? String(req.value)
        : Array.isArray(req.value)
          ? req.value.join(",")
          : String(req.value ?? "medium");
    requirements.push({
      id: req.id,
      label: req.label,
      evidence: req.evidence,
      op,
      value,
      type: req.type,
      weight: req.weight,
    });
  }

  const stop_factors: PositionStopFactor[] = enriched.stop_factors.map((stop) => ({
    id: stop.id,
    label: stop.label,
    risk_id: stop.evidence,
    level_gte: "high",
  }));

  return {
    id: enriched.id,
    version: enriched.version,
    title: enriched.title,
    description: enriched.goal,
    key_tasks,
    requirements,
    stop_factors,
    motivation_fit: enriched.motivation_fit,
  };
}