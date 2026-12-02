import { ARCHETYPES_CATALOG } from "@/lib/employeeAssessmentReport/rules/archetypesCatalog";
import {
  buildEvidenceContext,
  evaluateRuleSignal,
  type EvidenceContext,
} from "@/lib/employeeAssessmentReport/rules/evidenceContext";
import type { ArchetypeDefinition, ArchetypeMatch } from "@/lib/employeeAssessmentReport/rules/ruleEngineTypes";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

/**
 * Считает совпадение с поведенческими архетипами (0–100%).
 */
export function evaluateArchetypes(
  scorecards: ReadonlyArray<ScoreCard>,
  qualityFlags: ReadonlyArray<string>
): ArchetypeMatch[] {
  const ctx = buildEvidenceContext(scorecards, qualityFlags);
  const matches = ARCHETYPES_CATALOG.map((archetype) => _scoreArchetype(ctx, archetype));
  return matches
    .filter((m) => m.match > 0)
    .sort((a, b) => b.match - a.match);
}

function _scoreArchetype(ctx: EvidenceContext, archetype: ArchetypeDefinition): ArchetypeMatch {
  let maxWeight = 0;
  let earned = 0;
  const matched: string[] = [];

  for (const signal of archetype.signals) {
    maxWeight += signal.weight;
    if (evaluateRuleSignal(ctx, signal.evidence, signal.op, signal.value)) {
      earned += signal.weight;
      matched.push(signal.evidence);
    }
  }

  const match = maxWeight > 0 ? Math.round((earned / maxWeight) * 100) : 0;

  return {
    id: archetype.id,
    title: archetype.title,
    match,
    matched,
  };
}