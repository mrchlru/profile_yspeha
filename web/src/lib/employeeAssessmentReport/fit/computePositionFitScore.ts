import { POSITION_FIT_VERDICT_THRESHOLDS } from "@/lib/employeeAssessmentReport/fit/positionFitConfig";
import {
  formatScorecardQualityWarning,
  positionEvidenceRawPartialMargin,
} from "@/lib/employeeAssessmentReport/fit/positionEvidenceRawMargins";
import { isPositionFitReferenceOnlyEvidence } from "@/lib/employeeAssessmentReport/fit/positionFitReferenceOnlyEvidence";
import {
  readCategoryCodeForEvidence,
  readCategoryCodesForEvidence,
  resolveEvidenceFromScorecards,
} from "@/lib/employeeAssessmentReport/fit/resolveEvidenceFromScorecards";
import type {
  PositionFitMotivationBucket,
  PositionFitMotivationFitResult,
  PositionFitRequirementResult,
  PositionFitScoreResult,
  PositionFitVerdict,
  PositionProfileV1,
  PositionRequirement,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import {
  toEngineCategoryCode,
  toReportCategoryTitle,
} from "@/lib/positionProfiles/positionCategoryCodes";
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
    _decorateReferenceOnlyRequirement(req, _evaluateRequirement(req, input.scorecards))
  );

  const weighted = requirements.filter((r) => !r.reference_only);
  const scored = weighted.filter((r) => r.status !== "unknown");
  const totalWeight = scored.reduce((sum, r) => sum + r.weight, 0);
  const earned = scored.reduce((sum, r) => sum + r.weight * _statusPoints(r.status), 0);
  const allWeight = weighted.reduce((sum, r) => sum + r.weight, 0);
  const unknownShare = allWeight > 0 ? (allWeight - totalWeight) / allWeight : 1;

  const stop_factors_triggered = _evaluateStopFactors(
    input.profile,
    input.scorecards,
    input.rule_flags
  );

  const fit_percent = totalWeight > 0 ? Math.round((earned / totalWeight) * 100) : null;
  const mustIds = new Set(input.profile.requirements.filter((r) => r.type === "must").map((r) => r.id));
  const mustResults = requirements.filter(
    (r) => mustIds.has(r.requirement_id) && !r.reference_only
  );
  const mustNotMet = mustResults.some((r) => r.status === "not_met");
  const mustUnknown = mustResults.some((r) => r.status === "unknown");
  const stopHit = stop_factors_triggered.length > 0;

  let verdict: PositionFitVerdict = "does_not_fit";
  let final = true;

  if (stopHit || mustNotMet) {
    // Обязательное провалено или стоп — вердикт окончательный, «мало данных» не ставим.
    verdict = "does_not_fit";
    final = true;
  } else if (mustUnknown) {
    verdict = "insufficient_data";
    final = false;
  } else if (fit_percent !== null) {
    const baseVerdict = _verdictFromPercent(
      fit_percent,
      input.profile.requirements,
      requirements,
      stop_factors_triggered
    );
    if (
      unknownShare > POSITION_FIT_VERDICT_THRESHOLDS.unknownWeightMaxShare &&
      _unknownsCanChangeVerdict(
        baseVerdict,
        weighted,
        scored,
        input.profile.requirements,
        requirements
      )
    ) {
      verdict = "insufficient_data";
      final = false;
    } else {
      verdict = baseVerdict;
      final = true;
    }
  } else if (allWeight > 0) {
    verdict = "insufficient_data";
    final = false;
  }

  const motivation_fit = _evaluateMotivationFit(input.profile, input.scorecards);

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
    ...(motivation_fit ? { motivation_fit } : {}),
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

/**
 * «Мало данных» только если недостающие оценки ещё могут сдвинуть вердикт.
 * Если must/stop уже решили «не подходит» — сюда не попадаем.
 */
function _unknownsCanChangeVerdict(
  baseVerdict: PositionFitVerdict,
  weighted: ReadonlyArray<PositionFitRequirementResult>,
  scored: ReadonlyArray<PositionFitRequirementResult>,
  defs: ReadonlyArray<PositionRequirement>,
  results: ReadonlyArray<PositionFitRequirementResult>
): boolean {
  const unknowns = weighted.filter((row) => row.status === "unknown");
  if (unknowns.length === 0) {
    return false;
  }
  if (scored.length === 0) {
    return true;
  }
  const scoredEarned = scored.reduce((sum, row) => sum + row.weight * _statusPoints(row.status), 0);
  const scoredWeight = scored.reduce((sum, row) => sum + row.weight, 0);
  const unknownWeight = unknowns.reduce((sum, row) => sum + row.weight, 0);
  const totalWeight = scoredWeight + unknownWeight;
  if (totalWeight <= 0) {
    return true;
  }
  const optimisticPercent = Math.round(((scoredEarned + unknownWeight) / totalWeight) * 100);
  const pessimisticPercent = Math.round((scoredEarned / totalWeight) * 100);
  const optimistic = _verdictFromPercent(optimisticPercent, defs, results, []);
  const pessimistic = _verdictFromPercent(pessimisticPercent, defs, results, []);
  return optimistic !== pessimistic || optimistic !== baseVerdict || pessimistic !== baseVerdict;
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
  const must = results.filter((r) => mustIds.has(r.requirement_id) && !r.reference_only);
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
  const scorecard = _findScorecardForEvidence(scorecards, req.evidence);
  const data_warning =
    scorecard && scorecard.status !== "ok"
      ? formatScorecardQualityWarning(scorecard.quality_flags) ?? "Качество данных: методика неполная"
      : scorecard
        ? formatScorecardQualityWarning(scorecard.quality_flags) ?? undefined
        : undefined;

  const base = {
    requirement_id: req.id,
    label: req.label,
    evidence: [req.evidence],
    weight: req.weight,
    ...(data_warning ? { data_warning } : {}),
  };

  if (!resolved) {
    return {
      ...base,
      status: "unknown",
      comment: "Нет данных по методике",
    };
  }

  let status: PositionFitRequirementResult["status"] = "not_met";
  let comment = "";

  if (req.op === "level_gte" || req.op === "level_lte") {
    const scale = resolved.scale;
    if (!scale) {
      return {
        ...base,
        status: "unknown",
        comment: "Показатель не найден в ScoreCard",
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
      comment = `${scale.level_label} (сырой ${String(scale.raw)})`;
    } else {
      if (actual <= target) {
        status = "met";
      } else if (actual === target + 1) {
        status = "partial";
      } else {
        status = "not_met";
      }
      comment = `${scale.level_label} (сырой ${String(scale.raw)})`;
    }
  } else if (req.op === "raw_gte" || req.op === "raw_lte") {
    const scale = resolved.scale;
    const threshold = typeof req.value === "number" ? req.value : Number(req.value);
    if (!scale || Number.isNaN(threshold)) {
      return {
        ...base,
        status: "unknown",
        comment: "Нет сырого показателя или порога",
      };
    }
    const raw = Number(scale.raw);
    const margin = positionEvidenceRawPartialMargin(req.evidence);
    if (req.op === "raw_gte") {
      if (raw >= threshold) {
        status = "met";
      } else if (raw >= threshold - margin) {
        status = "partial";
      } else {
        status = "not_met";
      }
      comment = `не ниже ${String(threshold)}: фактически ${String(raw)}`;
    } else {
      if (raw <= threshold) {
        status = "met";
      } else if (raw <= threshold + margin) {
        status = "partial";
      } else {
        status = "not_met";
      }
      comment = `не выше ${String(threshold)}: фактически ${String(raw)}`;
    }
  } else if (req.op === "in" || req.op === "not_in") {
    const allowed = _normalizeCategoryList(req.value);
    const leadingCodes = readCategoryCodesForEvidence(resolved, req.evidence, "primary");
    const secondaryCodes = readCategoryCodesForEvidence(resolved, req.evidence, "secondary");
    if (leadingCodes.length === 0 && secondaryCodes.length === 0) {
      return {
        ...base,
        status: "unknown",
        comment: "Категория не определена",
      };
    }
    const titleList = (codes: ReadonlyArray<string>): string =>
      codes.length > 0
        ? codes.map((code) => toReportCategoryTitle(req.evidence, code)).join(", ")
        : "—";
    const leadingMatch = leadingCodes.some((code) =>
      _categoryInList(req.evidence, code, allowed)
    );
    const secondaryMatch = secondaryCodes.some((code) =>
      _categoryInList(req.evidence, code, allowed)
    );
    if (req.op === "in") {
      if (leadingMatch) {
        status = "met";
      } else if (secondaryMatch) {
        status = "partial";
      } else {
        status = "not_met";
      }
      comment = `норма: ${allowed.map((code) => toReportCategoryTitle(req.evidence, code)).join(", ")}; ведущие: ${titleList(leadingCodes)}; вторые: ${titleList(secondaryCodes)}`;
    } else {
      if (leadingMatch) {
        status = "not_met";
      } else if (secondaryMatch) {
        status = "partial";
      } else {
        status = "met";
      }
      comment = `недопустимо: ${allowed.map((code) => toReportCategoryTitle(req.evidence, code)).join(", ")}; ведущие: ${titleList(leadingCodes)}; вторые: ${titleList(secondaryCodes)}`;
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
    ...base,
    status,
    comment,
  };
}

function _decorateReferenceOnlyRequirement(
  req: PositionRequirement,
  result: PositionFitRequirementResult
): PositionFitRequirementResult {
  if (!isPositionFitReferenceOnlyEvidence(req.evidence)) {
    return result;
  }
  return {
    ...result,
    reference_only: true,
    comment: result.comment || "Справочно, не влияет на процент и вердикт",
  };
}

function _evaluateStopFactors(
  profile: PositionProfileV1,
  scorecards: ReadonlyArray<ScoreCard>,
  rule_flags: ReadonlyArray<RiskRuleFlag>
): string[] {
  const rank = { low: 0, medium: 1, high: 2, not_assessed: -1 };
  const triggered: string[] = [];
  for (const stop of profile.stop_factors) {
    if (stop.forbidden_categories) {
      const leading = _leadingCategories(scorecards, stop.risk_id);
      if (
        leading.length > 0 &&
        leading.every((code) =>
          _categoryInList(stop.risk_id, code, stop.forbidden_categories ?? [])
        )
      ) {
        triggered.push(stop.id);
      }
      continue;
    }
    if (stop.raw_threshold !== undefined) {
      const resolved = resolveEvidenceFromScorecards(scorecards, stop.risk_id);
      if (resolved?.scale && Number(resolved.scale.raw) >= stop.raw_threshold) {
        triggered.push(stop.id);
      }
      continue;
    }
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

/**
 * Ведущие категории. При равенстве баллов в `primary` попадает первая по порядку кода,
 * поэтому берём все равные: стоп-фактор не должен зависеть от порядка.
 */
function _leadingCategories(
  scorecards: ReadonlyArray<ScoreCard>,
  evidenceId: string
): string[] {
  const resolved = resolveEvidenceFromScorecards(scorecards, evidenceId);
  const primary = resolved ? readCategoryCodeForEvidence(resolved, evidenceId, "primary") : null;
  if (!resolved || !primary) {
    return [];
  }
  const counts = resolved.category?.counts;
  if (!counts || typeof counts !== "object") {
    return [primary];
  }
  const entries = Object.entries(counts as Record<string, number>);
  const top = entries.find(([code]) => code === primary)?.[1];
  return top === undefined
    ? [primary]
    : entries.filter(([, count]) => count === top).map(([code]) => code);
}

function _evaluateMotivationFit(
  profile: PositionProfileV1,
  scorecards: ReadonlyArray<ScoreCard>
): PositionFitMotivationFitResult | null {
  if (!profile.motivation_fit) {
    return null;
  }
  const resolved = resolveEvidenceFromScorecards(scorecards, "gerchikov.primary");
  if (!resolved) {
    return {
      leading: null,
      secondary: null,
      leading_bucket: "unknown",
      secondary_bucket: "unknown",
    };
  }
  const leading = readCategoryCodeForEvidence(resolved, "gerchikov.primary", "primary");
  const secondary = readCategoryCodeForEvidence(resolved, "gerchikov.primary", "secondary");
  return {
    leading,
    secondary,
    leading_bucket: _motivationBucket(leading, profile.motivation_fit),
    secondary_bucket: _motivationBucket(secondary, profile.motivation_fit),
  };
}

function _motivationBucket(
  code: string | null,
  fit: NonNullable<PositionProfileV1["motivation_fit"]>
): PositionFitMotivationBucket {
  if (!code) {
    return "unknown";
  }
  const inList = (list: ReadonlyArray<string>): boolean =>
    _categoryInList("gerchikov.primary", code, list);
  if (inList(fit.undesired)) {
    return "undesired";
  }
  if (inList(fit.preferred)) {
    return "preferred";
  }
  if (inList(fit.acceptable)) {
    return "acceptable";
  }
  return "unknown";
}

function _findScorecardForEvidence(
  scorecards: ReadonlyArray<ScoreCard>,
  evidenceId: string
): ScoreCard | null {
  for (const card of scorecards) {
    if (card.scales.some((scale) => scale.evidence_id === evidenceId)) {
      return card;
    }
    if (evidenceId.startsWith("gerchikov.") && card.method_id === "gerchikov_motivation") {
      return card;
    }
    if (evidenceId === "thomas.dominant" && card.method_id === "thomas_kilmann") {
      return card;
    }
    if (evidenceId === "keirsey.type" && card.method_id === "keirsey_temperament") {
      return card;
    }
  }
  return null;
}

function _normalizeCategoryList(value: PositionRequirement["value"]): string[] {
  if (Array.isArray(value)) {
    return value.map((part) => String(part).trim()).filter(Boolean);
  }
  return String(value)
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function _categoryInList(
  evidence: string,
  code: string,
  allowed: ReadonlyArray<string>
): boolean {
  const normalized = toEngineCategoryCode(evidence, code);
  return allowed.some((item) => toEngineCategoryCode(evidence, item) === normalized);
}