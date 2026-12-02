import type { RiskRuleDefinition } from "@/lib/employeeAssessmentReport/rules/ruleEngineTypes";

export const RISK_RULES_VERSION = 1 as const;

/**
 * Стартовый набор индикаторов риска (ТЗ §5). Пороги настраиваемые.
 */
export const RISK_RULES_CATALOG: ReadonlyArray<RiskRuleDefinition> = [
  {
    id: "rule_misconduct",
    title: "Риск нарушения правил и злоупотреблений",
    signals: [
      { evidence: "gerchikov.category", op: "includes_any", value: ["IN", "LU"], weight: 2 },
      { evidence: "rotter.locus", op: "eq", value: "external", weight: 1 },
      { evidence: "schubert.risk", op: "level_gte", value: "high", weight: 1 },
      { evidence: "rukavishnikov.PM", op: "level_lte", value: "low", weight: 1 },
    ],
    thresholds: { low: 1, medium: 2, high: 4 },
    min_signals_available: 3,
  },
  {
    id: "rule_shirking",
    title: "Имитация работы, низкая отдача",
    signals: [
      { evidence: "gerchikov.category", op: "includes_any", value: ["LU"], weight: 2 },
      { evidence: "rotter.locus", op: "eq", value: "external", weight: 1 },
      { evidence: "rukavishnikov.PM", op: "level_lte", value: "low", weight: 1 },
      { evidence: "rukavishnikov.LO", op: "level_gte", value: "high", weight: 1 },
    ],
    thresholds: { low: 2, medium: 3, high: 5 },
    min_signals_available: 3,
  },
  {
    id: "rule_conflict",
    title: "Конфликтность, давление на людей",
    signals: [
      { evidence: "thomas.competing", op: "dominant_style", value: "competing", weight: 2 },
      { evidence: "kos.communication", op: "level_lte", value: "low", weight: 1 },
      { evidence: "stress.type", op: "eq", value: "type_a", weight: 1 },
      { evidence: "rukavishnikov.LO", op: "level_gte", value: "medium", weight: 1 },
      { evidence: "maslach.DP", op: "level_gte", value: "medium", weight: 1 },
    ],
    thresholds: { low: 2, medium: 3, high: 5 },
    min_signals_available: 3,
  },
  {
    id: "rule_burnout_exit",
    title: "Выгорание и уход",
    signals: [
      { evidence: "rukavishnikov.PI", op: "level_gte", value: "high", weight: 2 },
      { evidence: "maslach.EE", op: "level_gte", value: "medium", weight: 1 },
      { evidence: "rukavishnikov.PM", op: "level_lte", value: "medium", weight: 1 },
      { evidence: "stress.type", op: "eq", value: "type_a", weight: 1 },
    ],
    thresholds: { low: 2, medium: 3, high: 5 },
    min_signals_available: 2,
  },
  {
    id: "rule_unreliable_answers",
    title: "Недостоверные ответы",
    signals: [
      { evidence: "quality.straight_lining", op: "eq", value: "true", weight: 2 },
      { evidence: "quality.too_fast", op: "eq", value: "true", weight: 1 },
    ],
    thresholds: { low: 1, medium: 2, high: 3 },
    min_signals_available: 1,
  },
];