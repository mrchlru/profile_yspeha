import type { PositionReportContext } from "@/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import {
  positionReportAiSchema,
  type PositionReportAiPayload,
} from "@/lib/employeeAssessmentReport/fit/positionReportAiSchema";

const STOP_WORD_PATTERNS = [
  /\bкэттелл\b/i,
  /\bcfit\b/i,
  /\bmbi\b/i,
  /\bкос\b/i,
  /\bипв\b/i,
  /\bизр\b/i,
  /\bроттер\b/i,
  /\bгерчиков\b/i,
  /\bрукавишников\b/i,
  /\bтомас\b/i,
  /\bкилманн\b/i,
  /\bвозможно\b/i,
  /\bвероятно\b/i,
  /\bтревожност/i,
  /\bсаботаж/i,
  /\bдиагноз/i,
];

export type PositionReportValidationIssue = {
  code: string;
  message: string;
};

/**
 * Проверяет ответ ИИ перед сохранением (ТЗ 5.4).
 */
export function validatePositionReportAi(input: {
  context: PositionReportContext;
  payload: unknown;
}): { ok: true; data: PositionReportAiPayload } | { ok: false; issues: PositionReportValidationIssue[] } {
  const parsed = positionReportAiSchema.safeParse(input.payload);
  if (!parsed.success) {
    return {
      ok: false,
      issues: [{ code: "schema", message: parsed.error.message }],
    };
  }

  const data = parsed.data;
  const issues: PositionReportValidationIssue[] = [];
  const requirementIds = new Set(input.context.requirements.map((r) => r.id));
  const dutyIds = new Set(input.context.position.duty_groups.map((group) => group.id));

  const partialOrNotMet = new Set(
    input.context.requirements
      .filter((r) => r.status === "частично" || r.status === "не выполнено")
      .map((r) => r.id)
  );
  const metIds = new Set(
    input.context.requirements.filter((r) => r.status === "выполнено").map((r) => r.id)
  );

  for (const flaw of data.flaws) {
    for (const reqId of flaw.requirement_ids) {
      if (!requirementIds.has(reqId)) {
        issues.push({ code: "unknown_requirement", message: `flaw: нет требования ${reqId}` });
      } else if (!partialOrNotMet.has(reqId)) {
        issues.push({
          code: "flaw_status",
          message: `flaw ссылается на требование не partial/not_met: ${reqId}`,
        });
      }
    }
    for (const dutyRef of flaw.duty_refs) {
      if (!dutyIds.has(dutyRef)) {
        issues.push({ code: "unknown_duty", message: `flaw: нет обязанности ${dutyRef}` });
      }
    }
  }

  for (const strength of data.strengths) {
    for (const reqId of strength.requirement_ids) {
      if (!metIds.has(reqId)) {
        issues.push({
          code: "strength_status",
          message: `strength только для met: ${reqId}`,
        });
      }
    }
  }

  for (const reqId of partialOrNotMet) {
    const covered = data.flaws.some((flaw) => flaw.requirement_ids.includes(reqId));
    if (!covered) {
      issues.push({
        code: "flaw_coverage",
        message: `partial/not_met не упомянут в flaws: ${reqId}`,
      });
    }
  }

  const blob = JSON.stringify(data).toLowerCase();
  for (const pattern of STOP_WORD_PATTERNS) {
    if (pattern.test(blob)) {
      issues.push({ code: "stop_word", message: `запрещённое слово: ${pattern.source}` });
    }
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }
  return { ok: true, data };
}