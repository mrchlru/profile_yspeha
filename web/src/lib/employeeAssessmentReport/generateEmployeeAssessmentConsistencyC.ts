import type { ConstructConsistencyMatrix } from "@/lib/employeeAssessmentReport/constructs/buildConstructConsistencyMatrix";
import { loadEmployeeAssessmentConsistencySystemPrompt } from "@/lib/employeeAssessmentReport/loadEmployeeAssessmentConsistencyPrompt";
import { runCodeConsistencyAudit } from "@/lib/employeeAssessmentReport/consistency/runCodeConsistencyAudit";
import type {
  ConsistencyAuditIssue,
  ConsistencyAuditV1,
} from "@/lib/employeeAssessmentReport/types/consistencyAuditTypes";
import type { EmployeeAssessmentAiReportV1 } from "@/lib/employeeAssessmentReport/types/aiReportTypes";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";
import { EMPLOYEE_ASSESSMENT_AI_RESPONSE_FORMAT } from "@/lib/employeeAssessmentReport/employeeAssessmentReportJsonFormat";
import { runEmployeeAssessmentLlmCompletion } from "@/lib/llm/employeeAssessmentLlmCompletion";
import { screeningServerLog } from "@/lib/logging/screeningServerLog";

export type ConsistencyCResult =
  | {
      ok: true;
      audit: ConsistencyAuditV1;
      source: "llm" | "code";
      model?: string;
    }
  | {
      ok: false;
      error: string;
      audit: ConsistencyAuditV1;
    };

/**
 * Вызов C: аудит согласованности отчёта (ТЗ §5.1, §7).
 */
export async function generateEmployeeAssessmentConsistencyC(input: {
  scorecards: ReadonlyArray<ScoreCard>;
  construct_matrix: ConstructConsistencyMatrix;
  ai_report: EmployeeAssessmentAiReportV1;
  sessionRef: string;
}): Promise<ConsistencyCResult> {
  const codeAudit = runCodeConsistencyAudit(input.ai_report, input.construct_matrix);

  const system = loadEmployeeAssessmentConsistencySystemPrompt();
  const userPayload = {
    scorecards: input.scorecards,
    construct_matrix: input.construct_matrix,
    ai_report: input.ai_report,
    promptVersion: system.version,
  };

  const completion = await runEmployeeAssessmentLlmCompletion({
    call: "consistency_c",
    logKind: "employee_report_llm_c",
    sessionRef: input.sessionRef,
    responseFormat: EMPLOYEE_ASSESSMENT_AI_RESPONSE_FORMAT,
    temperature: 0,
    messages: [
      { role: "system", content: system.text },
      { role: "user", content: JSON.stringify(userPayload) },
    ],
  });

  if (!completion.ok) {
    screeningServerLog("employee_report_llm_c", "fallback_code", {
      sessionRef: input.sessionRef,
      error: completion.error,
    });
    return {
      ok: true,
      audit: _mergeAudits(codeAudit, { ok: codeAudit.ok, issues: [] }),
      source: "code",
    };
  }

  let llmAudit: ConsistencyAuditV1;
  try {
    llmAudit = JSON.parse(completion.text) as ConsistencyAuditV1;
    if (!Array.isArray(llmAudit.issues)) {
      throw new Error("issues missing");
    }
  } catch {
    return {
      ok: false,
      error: "Модель C вернула невалидный JSON",
      audit: codeAudit,
    };
  }

  const merged = _mergeAudits(codeAudit, llmAudit);
  return {
    ok: true,
    audit: merged,
    source: "llm",
    model: completion.model,
  };
}

function _mergeAudits(
  code: ConsistencyAuditV1,
  llm: ConsistencyAuditV1
): ConsistencyAuditV1 {
  const byId = new Map<string, ConsistencyAuditIssue>();
  for (const issue of [...code.issues, ...llm.issues]) {
    byId.set(issue.issue_id, issue);
  }
  const issues = [...byId.values()];
  const blockers = issues.filter((i) => i.severity === "blocker");
  return { ok: blockers.length === 0, issues };
}