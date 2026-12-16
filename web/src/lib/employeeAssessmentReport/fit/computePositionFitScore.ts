import { POSITION_FIT_VERDICT_THRESHOLDS } from "@/lib/employeeAssessmentReport/fit/positionFitConfig";
import { resolveEvidenceFromScorecards } from "@/lib/employeeAssessmentReport/fit/resolveEvidenceFromScorecards";
import type {
  PositionFitRequirementResult,
  PositionFitScoreResult,
  PositionFitVerdict,
  PositionProfileV1,
  PositionRequirement,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import type { RiskRuleFlag } from "@/lib/employeeAssessmentReport/rules/ruleEngineTypes";
import type { ScoreCard, ScoreLevel } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

const LEVEL_RANK: Record<ScoreLevel, number> = {
  very_low: 0,
  low: 1,
  medium: 2,
  high: 3,
  very_high: 4,
  category: 2,
};

/**
 * Детерминированный fit-score по профилю должности (ТЗ §9). ИИ процент не меняет.
 */
export function computePositionFitScore(input: {
  profile: PositionProfileV1;
  scorecards: ReadonlyArray<ScoreCard>;
  rule_flags: ReadonlyArray<RiskRuleFlag>;
}): PositionFitScoreResult {
  const requirements = input.profile.requirements.map((req) =>
    _evaluateRequirement(req, input.scorecards)
  );

  const scored = requirements.filter((r) => r.status !== "unknown");
  const totalWeight = scored.reduce((sum, r) => sum + r.weight, 0);
  const earned = scored.reduce((sum, r) => sum + r.weight * _statusPoints(r.status), 0);
  const allWeight = requirements.reduce((sum, r) => sum + r.weight, 0);
  const unknownShare = allWeight > 0 ? (allWeight - totalWeight) / allWeight : 1;

  const stop_factors_triggered = _evaluateStopFactors(
    input.profile,
    input.rule_flags
  );

  let verdict: PositionFitVerdict = "does_not_fit";
  let fit_percent: number | null = null;
  const mustIds = new Set(input.profile.requirements.filter((r) => r.type === "must").map((r) => r.id));
  const mustUnknown = requirements.some(
    (r) => mustIds.has(r.requirement_id) && r.status === "unknown"
  );
  const final = !mustUnknown;

  if (unknownShare > POSITION_FIT_VERDICT_THRESHOLDS.unknownWeightMaxShare) {
    verdict = "insufficient_data";
    fit_percent = totalWeight > 0 ? Math.round((earned / totalWeight) * 100) : null;
  } else if (totalWeight > 0) {
    fit_percent = Math.round((earned / totalWeight) * 100);
    verdict = _verdictFromPercent(
      fit_percent,
      input.profile.requirements,
      requirements,
      stop_factors_triggered
    );
  }

  return {
    profile_id: input.profile.id,
    profile_version: input.profile.version,
    profile_title: input.profile.title,
    fit_percent,
    unknown_weight_share: Math.round(unknownShare * 1000) / 1000,
    verdict,
    final,
    stop_factors_triggered,
    requirements,
  };
}

function _statusPoints(status: PositionFitRequirementResult["status"]): number {
  if (status === "met") {
    return 1;
  }
  if (status === "partial") {
    return 0.5;
  }
  return 0;
}

function _verdictFromPercent(
  percent: number,
  defs: ReadonlyArray<PositionRequirement>,
  results: ReadonlyArray<PositionFitRequirementResult>,
  stopTriggered: ReadonlyArray<string>
): PositionFitVerdict {
  if (stopTriggered.length > 0) {
    return "does_not_fit";
  }
  const mustIds = new Set(defs.filter((d) => d.type === "must").map((d) => d.id));
  const must = results.filter((r) => mustIds.has(r.requirement_id));
  const mustNotMet = must.some((r) => r.status === "not_met");
  const mustPartialOnly = must.every((r) => r.status !== "not_met") && must.some((r) => r.status === "partial");

  if (percent >= POSITION_FIT_VERDICT_THRESHOLDS.fitsMinPercent && !mustNotMet && !mustPartialOnly) {
    return "fits";
  }
  if (percent >= POSITION_FIT_VERDICT_THRESHOLDS.conditionalMinPercent && !mustNotMet) {
    return "fits_with_conditions";
  }
  return "does_not_fit";
}

function _evaluateRequirement(
  req: PositionRequirement,
  scorecards: ReadonlyArray<ScoreCard>
): PositionFitRequirementResult {
  const resolved = resolveEvidenceFromScorecards(scorecards, req.evidence);
  if (!resolved) {
    return {
      requirement_id: req.id,
      label: req.label,
      status: "unknown",
      comment: "Нет данных по методике",
      evidence: [],
      weight: req.weight,
    };
  }

  let status: PositionFitRequirementResult["status"] = "not_met";
  let comment = "";

  if (req.op === "level_gte" || req.op === "level_lte") {
    const scale = resolved.scale;
    if (!scale) {
      return {
        requirement_id: req.id,
        label: req.label,
        status: "unknown",
        comment: "Показатель не найден в ScoreCard",
        evidence: [req.evidence],
        weight: req.weight,
      };
    }
    const actual = LEVEL_RANK[String(scale.level) as ScoreLevel] ?? null;
    const target = LEVEL_RANK[String(req.value) as ScoreLevel] ?? null;
    if (actual === null || target === null) {
      status = "unknown";
      comment = "Уровень не сопоставлен";
    } else if (req.op === "level_gte") {
      if (actual >= target) {
        status = "met";
      } else if (actual === target - 1) {
        status = "partial";
      } else {
        status = "not_met";
      }
      comment = `${scale.level_label} (сырой ${scale.raw})`;
    } else {
      if (actual <= target) {
        status = "met";
      } else if (actual === target + 1) {
        status = "partial";
      } else {
        status = "not_met";
      }
      comment = `${scale.level_label} (сырой ${scale.raw})`;
    }
  } else if (req.op === "eq") {
    const expected = String(req.value).toLowerCase();
    if (resolved.scale) {
      const level = String(resolved.scale.level).toLowerCase();
      const label = resolved.scale.level_label.toLowerCase();
      status =
        level === expected || label.includes(expected) ? "met" : "not_met";
      comment = resolved.scale.level_label;
    } else if (resolved.category) {
      const blob = JSON.stringify(resolved.category).toLowerCase();
      status = blob.includes(expected) ? "met" : "not_met";
      comment = "Категория методики";
    }
  }

  return {
    requirement_id: req.id,
    label: req.label,
    status,
    comment,
    evidence: [req.evidence],
    weight: req.weight,
  };
}

function _evaluateStopFactors(
  profile: PositionProfileV1,
  rule_flags: ReadonlyArray<RiskRuleFlag>
): string[] {
  const rank = { low: 0, medium: 1, high: 2, not_assessed: -1 };
  const triggered: string[] = [];
  for (const stop of profile.stop_factors) {
    const flag = rule_flags.find((r) => r.rule_id === stop.risk_id);
    if (!flag || flag.level === "not_assessed") {
      continue;
    }
    const need = rank[stop.level_gte];
    const actual = rank[flag.level];
    if (actual >= need) {
      triggered.push(stop.id);
    }
  }
  return triggered;
}