import type { ConstructConsistencyMatrix } from "@/lib/employeeAssessmentReport/constructs/buildConstructConsistencyMatrix";
import type {
  ConsistencyAuditIssue,
  ConsistencyAuditV1,
} from "@/lib/employeeAssessmentReport/types/consistencyAuditTypes";
import type { EmployeeAssessmentAiReportV1 } from "@/lib/employeeAssessmentReport/types/aiReportTypes";

/**
 * Детерминированный аудит (fallback / дополнение к вызову C).
 */
export function runCodeConsistencyAudit(
  report: EmployeeAssessmentAiReportV1,
  matrix: ConstructConsistencyMatrix
): ConsistencyAuditV1 {
  const issues: ConsistencyAuditIssue[] = [];

  const constructLevels = new Map(report.constructs.map((c) => [c.construct_id, c.level]));

  for (const row of matrix.rows) {
    if (!row.has_divergence) {
      continue;
    }
    const construct = report.constructs.find((c) => c.construct_id === row.construct_id);
    if (!construct) {
      issues.push({
        issue_id: `matrix_missing_construct_${row.construct_id}`,
        location: `constructs.${row.construct_id}`,
        quote: "",
        fix_hint: "Добавьте единый вывод по конструкту с объяснением расхождения шкал.",
        severity: "blocker",
      });
      continue;
    }
    if (construct.divergence !== "explained") {
      issues.push({
        issue_id: `matrix_unexplained_${row.construct_id}`,
        location: `constructs.${row.construct_id}`,
        quote: construct.verdict,
        fix_hint: "Расхождение в данных требует divergence=explained и explanation.",
        severity: "blocker",
      });
    }
  }

  void constructLevels;

  return { ok: issues.filter((i) => i.severity === "blocker").length === 0, issues };
}