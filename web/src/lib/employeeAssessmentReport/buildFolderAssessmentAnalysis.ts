import { buildFolderScoreCardBundle } from "@/lib/employeeAssessmentReport/scorecard/buildFolderScoreCardBundle";
import { loadFolderAssessmentSessions } from "@/lib/employeeAssessmentReport/scorecard/loadFolderAssessmentSessions";
import { evaluateArchetypes } from "@/lib/employeeAssessmentReport/rules/evaluateArchetypes";
import { evaluateRiskRules } from "@/lib/employeeAssessmentReport/rules/evaluateRiskRules";
import { detectAnswerQualityFlags } from "@/lib/employeeAssessmentReport/rules/detectAnswerQualityFlags";
import { resolveMissingMethods } from "@/lib/employeeAssessmentReport/rules/resolveMissingMethods";
import { ARCHETYPES_VERSION } from "@/lib/employeeAssessmentReport/rules/archetypesCatalog";
import { RISK_RULES_VERSION } from "@/lib/employeeAssessmentReport/rules/riskRulesCatalog";
import type { ArchetypeMatch, RiskRuleFlag } from "@/lib/employeeAssessmentReport/rules/ruleEngineTypes";
import type { FolderScoreCardBundle } from "@/lib/employeeAssessmentReport/scorecard/buildFolderScoreCardBundle";

export type FolderAssessmentAnalysis = FolderScoreCardBundle & {
  riskRulesVersion: typeof RISK_RULES_VERSION;
  archetypesVersion: typeof ARCHETYPES_VERSION;
  rule_flags: ReadonlyArray<RiskRuleFlag>;
  archetypes: ReadonlyArray<ArchetypeMatch>;
  quality_flags: ReadonlyArray<string>;
  missing_methods: ReadonlyArray<string>;
};

/**
 * ScoreCard + правила + архетипы + качество (ТЗ этап 1–2).
 */
export async function buildFolderAssessmentAnalysis(
  folderKey: string
): Promise<FolderAssessmentAnalysis | null> {
  const bundle = await buildFolderScoreCardBundle(folderKey);
  if (!bundle) {
    return null;
  }

  const sessions = await loadFolderAssessmentSessions(folderKey);
  const latestAudit = [...sessions].reverse().find((s) => s.auditAnswers);
  const qualityFlags = detectAnswerQualityFlags(latestAudit?.auditAnswers);

  const rule_flags = evaluateRiskRules(bundle.current, qualityFlags);
  const archetypes = evaluateArchetypes(bundle.current, qualityFlags);
  const missing_methods = resolveMissingMethods(bundle.current);

  return {
    ...bundle,
    riskRulesVersion: RISK_RULES_VERSION,
    archetypesVersion: ARCHETYPES_VERSION,
    rule_flags,
    archetypes,
    quality_flags: qualityFlags,
    missing_methods,
  };
}