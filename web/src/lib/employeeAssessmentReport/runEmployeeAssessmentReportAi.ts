import {
  runEmployeeAssessmentReportPipeline,
  type RunEmployeeAssessmentReportPipelineInput,
  type RunEmployeeAssessmentReportPipelineResult,
} from "@/lib/employeeAssessmentReport/runEmployeeAssessmentReportPipeline";

export type RunEmployeeAssessmentReportAiInput = RunEmployeeAssessmentReportPipelineInput & {
  /** lite — только вызов A без C (для отладки). */
  mode?: "full" | "lite";
};

export type RunEmployeeAssessmentReportAiResult = RunEmployeeAssessmentReportPipelineResult;

/**
 * Полный конвейер ИИ-отчёта (этапы 4–5) или lite-режим.
 */
export async function runEmployeeAssessmentReportAi(
  input: RunEmployeeAssessmentReportAiInput
): Promise<RunEmployeeAssessmentReportAiResult | null> {
  if (input.mode === "lite") {
    const { runEmployeeAssessmentReportLite } = await import(
      "@/lib/employeeAssessmentReport/runEmployeeAssessmentReportLite"
    );
    return runEmployeeAssessmentReportLite(input);
  }
  return runEmployeeAssessmentReportPipeline(input);
}