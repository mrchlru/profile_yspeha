import type { ScoreLevel } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

export type RiskLevel = "low" | "medium" | "high" | "not_assessed";

export type RuleSignalOperator =
  | "eq"
  | "includes_any"
  | "level_gte"
  | "level_lte"
  | "dominant_style"
  | "style_level_gte";

export type RuleSignal = {
  evidence: string;
  op: RuleSignalOperator;
  value: string | ReadonlyArray<string> | ScoreLevel;
  weight: number;
};

export type RiskRuleDefinition = {
  id: string;
  title: string;
  signals: ReadonlyArray<RuleSignal>;
  thresholds: { low: number; medium: number; high: number };
  min_signals_available: number;
};

export type ArchetypeDefinition = {
  id: string;
  title: string;
  signals: ReadonlyArray<RuleSignal>;
};

export type RiskRuleFlag = {
  rule_id: string;
  title: string;
  level: RiskLevel;
  score: number;
  matched: ReadonlyArray<string>;
  not_assessed_reason?: string;
};

export type ArchetypeMatch = {
  id: string;
  title: string;
  match: number;
  matched: ReadonlyArray<string>;
};