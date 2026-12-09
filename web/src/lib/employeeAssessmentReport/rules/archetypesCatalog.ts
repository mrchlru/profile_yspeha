import type { ArchetypeDefinition } from "@/lib/employeeAssessmentReport/rules/ruleEngineTypes";

export const ARCHETYPES_VERSION = 1 as const;

/**
 * Поведенческие архетипы (ТЗ §5), совпадение 0–100%.
 */
export const ARCHETYPES_CATALOG: ReadonlyArray<ArchetypeDefinition> = [
  {
    id: "result_leader",
    title: "Результативный руководитель",
    signals: [
      { evidence: "kos.organization", op: "level_gte", value: "high", weight: 2 },
      { evidence: "kos.communication", op: "level_gte", value: "medium", weight: 1 },
      { evidence: "rotter.locus", op: "eq", value: "internal", weight: 1 },
      { evidence: "thomas.collaborating", op: "dominant_style", value: "collaborating", weight: 1 },
      { evidence: "stress.type", op: "eq", value: "type_b", weight: 1 },
    ],
  },
  {
    id: "reliable_executor",
    title: "Надёжный исполнитель регламента",
    signals: [
      { evidence: "gerchikov.category", op: "includes_any", value: ["PA"], weight: 2 },
      { evidence: "schubert.risk", op: "level_lte", value: "medium", weight: 1 },
      { evidence: "rukavishnikov.PI", op: "level_lte", value: "medium", weight: 1 },
    ],
  },
  {
    id: "dominant",
    title: "Властный доминант",
    signals: [
      { evidence: "thomas.competing", op: "dominant_style", value: "competing", weight: 2 },
      { evidence: "kos.organization", op: "level_gte", value: "medium", weight: 1 },
      { evidence: "kos.communication", op: "level_lte", value: "medium", weight: 1 },
      { evidence: "stress.type", op: "eq", value: "type_a", weight: 1 },
    ],
  },
  {
    id: "passenger",
    title: "Пассажир",
    signals: [
      { evidence: "gerchikov.category", op: "includes_any", value: ["LU"], weight: 2 },
      { evidence: "rotter.locus", op: "eq", value: "external", weight: 2 },
      { evidence: "rukavishnikov.PM", op: "level_lte", value: "medium", weight: 1 },
    ],
  },
  {
    id: "opportunist",
    title: "Оппортунист",
    signals: [
      { evidence: "gerchikov.category", op: "includes_any", value: ["IN"], weight: 2 },
      { evidence: "schubert.risk", op: "level_gte", value: "high", weight: 1 },
      { evidence: "rotter.locus", op: "eq", value: "external", weight: 1 },
    ],
  },
  {
    id: "valuable_burning",
    title: "Ценный, но выгорающий",
    signals: [
      { evidence: "rukavishnikov.PM", op: "level_gte", value: "high", weight: 2 },
      { evidence: "rukavishnikov.PI", op: "level_gte", value: "medium", weight: 1 },
      { evidence: "maslach.EE", op: "level_gte", value: "medium", weight: 1 },
    ],
  },
];