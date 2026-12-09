import { AUDIT_STEPS } from "@/lib/audit/auditSteps";
import type { AuditInternalKey } from "@/lib/audit/auditTypes";

export const METHODS_REGISTRY_VERSION = 1 as const;

export type AssessmentMethodId =
  | "rukavishnikov_burnout"
  | "maslach_mbi"
  | "kos_communicative_organizational"
  | "thomas_kilmann"
  | "gerchikov_motivation"
  | "schubert_risk"
  | "rotter_locus"
  | "keirsey_temperament"
  | "thomas_kilmann"
  | "jenkins_type_a";

export type AssessmentMethodSource = {
  /** Источник ответов. */
  kind: "audit_step" | "standalone_burnout";
  audit_step_index?: number;
  internal_key?: AuditInternalKey;
  expected_items: number;
};

export type AssessmentMethodRegistryEntry = {
  method_id: AssessmentMethodId;
  method_name: string;
  sources: ReadonlyArray<AssessmentMethodSource>;
};

/**
 * Реестр методик для ScoreCard и ИИ-отчёта (ТЗ §4). Шаги сверены с `AUDIT_STEPS`.
 */
export const ASSESSMENT_METHOD_REGISTRY: ReadonlyArray<AssessmentMethodRegistryEntry> = [
  {
    method_id: "rukavishnikov_burnout",
    method_name: "Психическое выгорание (Рукавишников)",
    sources: [
      {
        kind: "audit_step",
        audit_step_index: 19,
        internal_key: "maslach_burnout",
        expected_items: 72,
      },
    ],
  },
  {
    method_id: "maslach_mbi",
    method_name: "Маслач MBI (короткая)",
    sources: [
      {
        kind: "audit_step",
        audit_step_index: 25,
        internal_key: "maslach_mbi_short",
        expected_items: 22,
      },
      { kind: "standalone_burnout", expected_items: 22 },
    ],
  },
  {
    method_id: "kos_communicative_organizational",
    method_name: "КОС-1 (коммуникативные и организаторские)",
    sources: [
      {
        kind: "audit_step",
        audit_step_index: 23,
        internal_key: "kos_communicative_organizational",
        expected_items: 40,
      },
    ],
  },
  {
    method_id: "thomas_kilmann",
    method_name: "Томас–Килманн (стили конфликта)",
    sources: [
      {
        kind: "audit_step",
        audit_step_index: 20,
        internal_key: "thomas_kilmann_conflict",
        expected_items: 30,
      },
    ],
  },
  {
    method_id: "gerchikov_motivation",
    method_name: "Герчиков (мотивационный тип)",
    sources: [
      {
        kind: "audit_step",
        audit_step_index: 21,
        internal_key: "gerchikov_motivation_full",
        expected_items: 16,
      },
    ],
  },
  {
    method_id: "schubert_risk",
    method_name: "Шуберт (готовность к риску)",
    sources: [
      {
        kind: "audit_step",
        audit_step_index: 5,
        internal_key: "schubert_risk_full",
        expected_items: 25,
      },
    ],
  },
  {
    method_id: "rotter_locus",
    method_name: "Роттер (локус контроля)",
    sources: [
      {
        kind: "audit_step",
        audit_step_index: 8,
        internal_key: "rotter_locus",
        expected_items: 29,
      },
    ],
  },
  {
    method_id: "keirsey_temperament",
    method_name: "Кейрси (психотип)",
    sources: [
      {
        kind: "audit_step",
        audit_step_index: 18,
        internal_key: "keirsey_temperament",
        expected_items: 70,
      },
    ],
  },
  {
    method_id: "jenkins_type_a",
    method_name: "Тип А/Б (Дженкинс)",
    sources: [
      {
        kind: "audit_step",
        audit_step_index: 6,
        internal_key: "type_a_jenkins_short",
        expected_items: 20,
      },
    ],
  },
  {
    method_id: "thomas_kilmann",
    method_name: "Томас–Килманн",
    sources: [
      {
        kind: "audit_step",
        audit_step_index: 20,
        internal_key: "thomas_kilmann_conflict",
        expected_items: 30,
      },
    ],
  },
];

/** Проверяет согласованность реестра с конфигом шагов аудита (для тестов). */
export function validateAssessmentMethodRegistry(): string[] {
  const errors: string[] = [];
  for (const entry of ASSESSMENT_METHOD_REGISTRY) {
    for (const source of entry.sources) {
      if (source.kind !== "audit_step" || source.audit_step_index === undefined) {
        continue;
      }
      const step = AUDIT_STEPS.find((s) => s.stepIndex === source.audit_step_index);
      if (!step) {
        errors.push(`${entry.method_id}: нет шага ${source.audit_step_index}`);
        continue;
      }
      if (source.internal_key && step.internalKey !== source.internal_key) {
        errors.push(
          `${entry.method_id}: шаг ${source.audit_step_index} internalKey ${step.internalKey} ≠ ${source.internal_key}`
        );
      }
    }
  }
  return errors;
}