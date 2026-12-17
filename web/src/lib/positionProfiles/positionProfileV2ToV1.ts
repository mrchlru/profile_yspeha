import type {
  PositionProfileV1,
  PositionProfileV2,
  PositionRequirement,
  PositionRequirementOperator,
  PositionStopFactor,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { ensureBaseStopFactors } from "@/lib/positionProfiles/positionProfileDefaults";

function _normalizeOperator(
  op: PositionRequirementV2Op | undefined
): PositionRequirementOperator {
  if (op === "raw_gte" || op === "gte") {
    return "raw_gte";
  }
  if (op === "raw_lte") {
    return "raw_lte";
  }
  if (op === "level_lte") {
    return "level_lte";
  }
  if (op === "eq") {
    return "eq";
  }
  if (op === "in" || op === "not_in") {
    return op;
  }
  return "level_gte";
}

type PositionRequirementV2Op =
  | "level_gte"
  | "level_lte"
  | "eq"
  | "raw_gte"
  | "raw_lte"
  | "in"
  | "not_in"
  | "gte"
  | undefined;

/**
 * Адаптер для движка fit: переносит операторы бланка без потери смысла (ТЗ 4).
 */
export function positionProfileV2ToV1(profile: PositionProfileV2): PositionProfileV1 {
  const enriched = ensureBaseStopFactors(profile);
  const key_tasks = enriched.duty_groups.flatMap((g) => g.items);
  const requirements: PositionRequirement[] = [];
  for (const req of enriched.requirements) {
    if (!req.evidence) {
      continue;
    }
    const op = _normalizeOperator(req.op as PositionRequirementV2Op);
    let value: PositionRequirement["value"];
    if (op === "in" || op === "not_in") {
      value = Array.isArray(req.value)
        ? req.value
        : String(req.value ?? "")
            .split(/[,;]/)
            .map((part) => part.trim())
            .filter(Boolean);
    } else if (typeof req.value === "number") {
      value = req.value;
    } else if (Array.isArray(req.value)) {
      value = req.value.join(",");
    } else {
      value = (req.value ?? "medium") as PositionRequirement["value"];
    }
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
    ...(typeof stop.value === "number" ? { raw_threshold: stop.value } : {}),
    ...(stop.op === "not_in"
      ? {
          forbidden_categories: Array.isArray(stop.value)
            ? stop.value.map(String)
            : String(stop.value).split(/[,;]/),
        }
      : {}),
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