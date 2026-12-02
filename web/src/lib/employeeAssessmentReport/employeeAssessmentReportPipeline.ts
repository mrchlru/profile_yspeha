/**
 * Конвейер ИИ-отчёта по оценке сотрудника (ТЗ §3, §12).
 *
 * Этапы 1–3 (ScoreCard, правила, PDF) — в разработке. LLM-слой (вызовы A/B/C) — готов как задел.
 */
export const EMPLOYEE_ASSESSMENT_PIPELINE_STEPS = [
  "collect_sessions",
  "score_methods",
  "rule_engine",
  "llm_analysis_a",
  "llm_fit_b",
  "validate",
  "llm_consistency_c",
  "render_pdf",
] as const;

export type EmployeeAssessmentPipelineStep =
  (typeof EMPLOYEE_ASSESSMENT_PIPELINE_STEPS)[number];

export type EmployeeAssessmentPipelineStatus =
  | "not_started"
  | "scaffold_only"
  | "needs_review"
  | "ready";

/**
 * Текущая готовность конвейера (для админки и логов).
 */
export function readEmployeeAssessmentPipelineStatus(): {
  status: EmployeeAssessmentPipelineStatus;
  implementedSteps: ReadonlyArray<EmployeeAssessmentPipelineStep>;
  note: string;
} {
  return {
    status: "scaffold_only",
    implementedSteps: [
      "collect_sessions",
      "score_methods",
      "rule_engine",
      "llm_analysis_a",
      "validate",
      "llm_consistency_c",
      "render_pdf",
      "llm_fit_b",
    ],
    note:
      "Этапы 1–6 в проде; 7–8 — задел (fit без каталога профилей). UI на карточке папки.",
  };
}