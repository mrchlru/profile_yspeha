import { RISK_RULES_CATALOG } from "@/lib/employeeAssessmentReport/rules/riskRulesCatalog";
import {
  buildEvidenceContext,
  evaluateRuleSignal,
  type EvidenceContext,
} from "@/lib/employeeAssessmentReport/rules/evidenceContext";
import type { RiskRuleDefinition, RiskRuleFlag } from "@/lib/employeeAssessmentReport/rules/ruleEngineTypes";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

/**
 * Оценивает индикаторы риска по ScoreCard (ТЗ §5).
 */
export function evaluateRiskRules(
  scorecards: ReadonlyArray<ScoreCard>,
  qualityFlags: ReadonlyArray<string>
): RiskRuleFlag[] {
  const ctx = buildEvidenceContext(scorecards, qualityFlags);
  return RISK_RULES_CATALOG.map((rule) => _evaluateRule(ctx, rule));
}

function _evaluateRule(ctx: EvidenceContext, rule: RiskRuleDefinition): RiskRuleFlag {
  let available = 0;
  let score = 0;
  const matched: string[] = [];

  for (const signal of rule.signals) {
    if (!_signalHasData(ctx, signal.evidence)) {
      continue;
    }
    available += 1;
    if (evaluateRuleSignal(ctx, signal.evidence, signal.op, signal.value)) {
      score += signal.weight;
      matched.push(signal.evidence);
    }
  }

  if (available < rule.min_signals_available) {
    return {
      rule_id: rule.id,
      title: rule.title,
      level: "not_assessed",
      score,
      matched,
      not_assessed_reason: `Доступно сигналов ${available} из ${rule.min_signals_available}`,
    };
  }

  let level: RiskRuleFlag["level"] = "low";
  if (score >= rule.thresholds.high) {
    level = "high";
  } else if (score >= rule.thresholds.medium) {
    level = "medium";
  }

  return {
    rule_id: rule.id,
    title: rule.title,
    level,
    score,
    matched,
  };
}

function _signalHasData(ctx: EvidenceContext, evidence: string): boolean {
  if (evidence.startsWith("quality.")) {
    return true;
  }
  if (evidence === "gerchikov.category") {
    return ctx.categories.has("gerchikov");
  }
  if (evidence === "rotter.locus") {
    return ctx.categories.has("rotter");
  }
  if (evidence.startsWith("thomas.")) {
    return ctx.categories.has("thomas");
  }
  if (evidence === "stress.type") {
    return ctx.categories.has("stress");
  }
  return ctx.scales.has(evidence);
}