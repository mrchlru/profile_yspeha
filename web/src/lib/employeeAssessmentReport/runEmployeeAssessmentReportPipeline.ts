import type { FolderAssessmentAnalysis } from "@/lib/employeeAssessmentReport/buildFolderAssessmentAnalysis";
import { buildFolderAssessmentAnalysis } from "@/lib/employeeAssessmentReport/buildFolderAssessmentAnalysis";
import { anonymizeDisplayNameForAi } from "@/lib/employeeAssessmentReport/anonymizeSubjectForAi";
import { buildConstructConsistencyMatrix } from "@/lib/employeeAssessmentReport/constructs/buildConstructConsistencyMatrix";
import { EMPLOYEE_ASSESSMENT_AI_OPENAI_RESPONSE_FORMAT } from "@/lib/employeeAssessmentReport/employeeAssessmentAiReportOpenAiSchema";
import { EMPLOYEE_ASSESSMENT_AI_RESPONSE_FORMAT } from "@/lib/employeeAssessmentReport/employeeAssessmentReportJsonFormat";
import {
  generateEmployeeAssessmentAnalysisA,
  type EmployeeAssessmentAnalysisResult,
} from "@/lib/employeeAssessmentReport/generateEmployeeAssessmentAnalysisA";
import { generateEmployeeAssessmentConsistencyC } from "@/lib/employeeAssessmentReport/generateEmployeeAssessmentConsistencyC";
import { validateAiReport } from "@/lib/employeeAssessmentReport/validateAiReport";
import type { ConsistencyAuditV1 } from "@/lib/employeeAssessmentReport/types/consistencyAuditTypes";
import type { EmployeeAssessmentAiReportV1 } from "@/lib/employeeAssessmentReport/types/aiReportTypes";
import { resolveEmployeeAssessmentLlmProvider } from "@/lib/llm/employeeAssessmentLlmConfig";
import { screeningServerLog } from "@/lib/logging/screeningServerLog";

export type RunEmployeeAssessmentReportPipelineInput = {
  folderKey: string;
  reportAudience?: "hr_full" | "manager_brief" | "employee_feedback";
  roleContext?: "кандидат" | "сотрудник";
  currentPosition?: string | null;
  useStrictSchema?: boolean;
};

export type EmployeeAssessmentPipelineStatus = "ready" | "needs_review" | "failed";

export type RunEmployeeAssessmentReportPipelineResult = {
  status: EmployeeAssessmentPipelineStatus;
  analysis: FolderAssessmentAnalysis;
  construct_matrix: ReturnType<typeof buildConstructConsistencyMatrix>;
  ai: EmployeeAssessmentAnalysisResult;
  validation: { ok: boolean; errors?: string[] };
  consistency: ConsistencyAuditV1;
  consistency_source?: "llm" | "code";
  revision_rounds: number;
  pdf_ready: boolean;
  review_issues: ReadonlyArray<string>;
};

/**
 * Этапы 4–5: A → validate → retry → C → retry → needs_review|ready.
 */
export async function runEmployeeAssessmentReportPipeline(
  input: RunEmployeeAssessmentReportPipelineInput
): Promise<RunEmployeeAssessmentReportPipelineResult | null> {
  const analysis = await buildFolderAssessmentAnalysis(input.folderKey);
  if (!analysis) {
    return null;
  }

  const audience = input.reportAudience ?? "hr_full";
  const sessionRef = analysis.sessions.at(-1)?.sessionId ?? input.folderKey;
  const methodIds = [
    ...new Set([
      ...analysis.current.map((c) => c.method_id),
      ...analysis.missing_methods,
    ]),
  ];
  const construct_matrix = buildConstructConsistencyMatrix(
    analysis.current,
    analysis.history
  );

  const useStrict =
    input.useStrictSchema !== false && resolveEmployeeAssessmentLlmProvider() === "openai";

  const baseInput = {
    reportAudience: audience,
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
  };

  const llmOptions = {
    methodIds,
    responseFormat: useStrict
      ? EMPLOYEE_ASSESSMENT_AI_OPENAI_RESPONSE_FORMAT
      : EMPLOYEE_ASSESSMENT_AI_RESPONSE_FORMAT,
  };

  let revision_rounds = 0;
  let report: EmployeeAssessmentAiReportV1 | null = null;
  let ai: EmployeeAssessmentAnalysisResult = { ok: false, error: "Не вызывался" };
  let validation: { ok: boolean; errors?: string[] } = { ok: false, errors: ["no_report"] };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    revision_rounds = attempt;
    ai = await generateEmployeeAssessmentAnalysisA(
      {
        ...baseInput,
        revision:
          attempt > 0 && validation.errors
            ? {
                code_validation_errors: validation.errors,
                previous_report: report ?? undefined,
              }
            : undefined,
      },
      llmOptions
    );
    if (!ai.ok) {
      return _failedResult(analysis, construct_matrix, ai, validation, revision_rounds);
    }
    report = ai.report;
    const v = validateAiReport(report, {
      scorecards: analysis.current,
      rule_flags: analysis.rule_flags,
      missing_methods: analysis.missing_methods,
      construct_matrix,
      report_audience: audience,
    });
    validation = v.ok ? { ok: true } : { ok: false, errors: v.errors };
    if (v.ok) {
      break;
    }
  }

  if (!ai.ok || !report || !validation.ok) {
    return _needsReviewAfterValidation(
      analysis,
      construct_matrix,
      ai,
      validation,
      revision_rounds
    );
  }

  let consistency = await _runConsistencyC(report, analysis, construct_matrix, sessionRef);
  let consistency_source: "llm" | "code" | undefined = consistency.source;

  if (!consistency.audit.ok) {
    const blockers = consistency.audit.issues.filter((i) => i.severity === "blocker");
    ai = await generateEmployeeAssessmentAnalysisA(
      {
        ...baseInput,
        revision: {
          consistency_issues: blockers,
          previous_report: report,
        },
      },
      llmOptions
    );
    revision_rounds += 1;
    if (!ai.ok) {
      return _failedResult(analysis, construct_matrix, ai, validation, revision_rounds);
    }
    report = ai.report;
    const v2 = validateAiReport(report, {
      scorecards: analysis.current,
      rule_flags: analysis.rule_flags,
      missing_methods: analysis.missing_methods,
      construct_matrix,
      report_audience: audience,
    });
    validation = v2.ok ? { ok: true } : { ok: false, errors: v2.errors };
    if (!v2.ok) {
      return _needsReviewAfterValidation(
        analysis,
        construct_matrix,
        ai,
        validation,
        revision_rounds,
        consistency.audit
      );
    }
    consistency = await _runConsistencyC(report, analysis, construct_matrix, sessionRef);
    consistency_source = consistency.source;
  }

  const blockers = consistency.audit.issues.filter((i) => i.severity === "blocker");
  if (blockers.length > 0) {
    const review_issues = blockers.map(
      (i) => `${i.location}: ${i.fix_hint}${i.quote ? ` («${i.quote.slice(0, 80)}»)` : ""}`
    );
    screeningServerLog("employee_report_pipeline", "needs_review", {
      folderKey: input.folderKey,
      issues: review_issues.slice(0, 5),
    });
    return {
      status: "needs_review",
      analysis,
      construct_matrix,
      ai,
      validation,
      consistency: consistency.audit,
      consistency_source,
      revision_rounds,
      pdf_ready: false,
      review_issues,
    };
  }

  return {
    status: "ready",
    analysis,
    construct_matrix,
    ai,
    validation,
    consistency: consistency.audit,
    consistency_source,
    revision_rounds,
    pdf_ready: true,
    review_issues: [],
  };
}

async function _runConsistencyC(
  report: EmployeeAssessmentAiReportV1,
  analysis: FolderAssessmentAnalysis,
  construct_matrix: ReturnType<typeof buildConstructConsistencyMatrix>,
  sessionRef: string
) {
  return generateEmployeeAssessmentConsistencyC({
    scorecards: analysis.current,
    construct_matrix,
    ai_report: report,
    sessionRef,
  });
}

function _failedResult(
  analysis: FolderAssessmentAnalysis,
  construct_matrix: ReturnType<typeof buildConstructConsistencyMatrix>,
  ai: EmployeeAssessmentAnalysisResult,
  validation: { ok: boolean; errors?: string[] },
  revision_rounds: number
): RunEmployeeAssessmentReportPipelineResult {
  return {
    status: "failed",
    analysis,
    construct_matrix,
    ai,
    validation,
    consistency: { ok: false, issues: [] },
    revision_rounds,
    pdf_ready: false,
    review_issues: !ai.ok ? [ai.error] : validation.errors ?? [],
  };
}

function _needsReviewAfterValidation(
  analysis: FolderAssessmentAnalysis,
  construct_matrix: ReturnType<typeof buildConstructConsistencyMatrix>,
  ai: EmployeeAssessmentAnalysisResult,
  validation: { ok: boolean; errors?: string[] },
  revision_rounds: number,
  consistency: ConsistencyAuditV1 = { ok: false, issues: [] }
): RunEmployeeAssessmentReportPipelineResult {
  return {
    status: "needs_review",
    analysis,
    construct_matrix,
    ai,
    validation,
    consistency,
    revision_rounds,
    pdf_ready: false,
    review_issues: validation.errors ?? [],
  };
}