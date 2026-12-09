import { buildFolderAssessmentAnalysis } from "@/lib/employeeAssessmentReport/buildFolderAssessmentAnalysis";
import { anonymizeDisplayNameForAi } from "@/lib/employeeAssessmentReport/anonymizeSubjectForAi";
import { buildConstructConsistencyMatrix } from "@/lib/employeeAssessmentReport/constructs/buildConstructConsistencyMatrix";
import { EMPLOYEE_ASSESSMENT_AI_OPENAI_RESPONSE_FORMAT } from "@/lib/employeeAssessmentReport/employeeAssessmentAiReportOpenAiSchema";
import { EMPLOYEE_ASSESSMENT_AI_RESPONSE_FORMAT } from "@/lib/employeeAssessmentReport/employeeAssessmentReportJsonFormat";
import {
  generateEmployeeAssessmentAnalysisA,
  type EmployeeAssessmentAnalysisResult,
} from "@/lib/employeeAssessmentReport/generateEmployeeAssessmentAnalysisA";
import type { RunEmployeeAssessmentReportPipelineInput } from "@/lib/employeeAssessmentReport/runEmployeeAssessmentReportPipeline";
import type { RunEmployeeAssessmentReportPipelineResult } from "@/lib/employeeAssessmentReport/runEmployeeAssessmentReportPipeline";
import { validateEmployeeAssessmentAiReportShape } from "@/lib/employeeAssessmentReport/validateAiReport";
import { resolveEmployeeAssessmentLlmProvider } from "@/lib/llm/employeeAssessmentLlmConfig";

/**
 * Только вызов A + форма JSON (без C и PDF-gate).
 */
export async function runEmployeeAssessmentReportLite(
  input: RunEmployeeAssessmentReportPipelineInput
): Promise<RunEmployeeAssessmentReportPipelineResult | null> {
  const analysis = await buildFolderAssessmentAnalysis(input.folderKey);
  if (!analysis) {
    return null;
  }

  const sessionRef = analysis.sessions.at(-1)?.sessionId ?? input.folderKey;
  const methodIds = [
    ...new Set([
      ...analysis.current.map((c) => c.method_id),
      ...analysis.missing_methods,
    ]),
  ];

  const useStrict =
    input.useStrictSchema !== false && resolveEmployeeAssessmentLlmProvider() === "openai";

  const ai: EmployeeAssessmentAnalysisResult = await generateEmployeeAssessmentAnalysisA(
    {
      reportAudience: input.reportAudience ?? "hr_full",
      subject: {
        display_name: anonymizeDisplayNameForAi(analysis.personDisplayName),
        role_context: input.roleContext ?? "кандидат",
        current_position: input.currentPosition ?? null,
      },
      scorecards: analysis.current,
      history: analysis.history,
      rule_flags: analysis.rule_flags,
      archetypes: analysis.archetypes,
      quality_flags: analysis.quality_flags,
      missing_methods: analysis.missing_methods,
      sessionRef,
    },
    {
      methodIds,
      responseFormat: useStrict
        ? EMPLOYEE_ASSESSMENT_AI_OPENAI_RESPONSE_FORMAT
        : EMPLOYEE_ASSESSMENT_AI_RESPONSE_FORMAT,
    }
  );

  const validation =
    ai.ok
      ? validateEmployeeAssessmentAiReportShape(ai.report)
      : { ok: false as const, errors: [ai.error] };

  const construct_matrix = buildConstructConsistencyMatrix(
    analysis.current,
    analysis.history
  );

  return {
    status: ai.ok && validation.ok ? "ready" : "failed",
    analysis,
    construct_matrix,
    ai,
    validation,
    consistency: { ok: true, issues: [] },
    revision_rounds: 0,
    pdf_ready: false,
    review_issues: validation.ok ? [] : validation.errors ?? [],
  };
}