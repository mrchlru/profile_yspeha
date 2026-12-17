import type { PositionReportContext } from "@/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import { checkPositionReportLevelConsistency } from "@/lib/employeeAssessmentReport/fit/checkPositionReportLevelConsistency";
import { normalizePositionReportAiJson } from "@/lib/employeeAssessmentReport/fit/normalizePositionReportAiJson";
import {
  positionReportAiSchema,
  type PositionReportAiPayload,
} from "@/lib/employeeAssessmentReport/fit/positionReportAiSchema";
import { repairPositionReportAiPayload } from "@/lib/employeeAssessmentReport/fit/repairPositionReportAiPayload";

/** Подстроки (без \\b — кириллица и латиница в одном списке). */
const STOP_WORD_FRAGMENTS = [
  "кэттелл",
  "cfit",
  "mbi",
  "кос",
  "ипв",
  "изр",
  "роттер",
  "герчиков",
  "рукавишников",
  "томас",
  "килманн",
  "возможно",
  "вероятно",
  "тревожност",
  "саботаж",
  "диагноз",
] as const;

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
}):
  | { ok: true; data: PositionReportAiPayload; warnings: ReadonlyArray<string> }
  | { ok: false; issues: PositionReportValidationIssue[]; warnings: ReadonlyArray<string> } {
  const parsed = positionReportAiSchema.safeParse(
    normalizePositionReportAiJson(input.payload, input.context)
  );
  if (!parsed.success) {
    return {
      ok: false,
      issues: [{ code: "schema", message: parsed.error.message }],
      warnings: [],
    };
  }

  const data = repairPositionReportAiPayload(parsed.data, input.context);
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

  const blob = JSON.stringify(data);
  for (const fragment of STOP_WORD_FRAGMENTS) {
    if (_textHasStopFragment(blob, fragment)) {
      issues.push({ code: "stop_word", message: `запрещённое слово: ${fragment}` });
    }
  }

  const allowedNumbers = _collectContextNumbers(input.context);
  for (const unknown of _findUnknownNumbers(data, allowedNumbers)) {
    issues.push({ code: "unknown_number", message: `число вне контекста: ${unknown}` });
  }

  const warnings = checkPositionReportLevelConsistency({
    context: input.context,
    payload: data,
  });

  if (issues.length > 0) {
    return { ok: false, issues, warnings };
  }
  return { ok: true, data, warnings };
}

function _textHasStopFragment(text: string, fragment: string): boolean {
  const needle = fragment.toLowerCase();
  if (needle.length <= 3) {
    const re = new RegExp(`(?:^|[^\\p{L}])${needle}(?:$|[^\\p{L}])`, "iu");
    return re.test(text);
  }
  return text.toLowerCase().includes(needle);
}

function _collectContextNumbers(context: PositionReportContext): Set<string> {
  const raw = JSON.stringify(context);
  const matches = raw.match(/\d+(?:[.,]\d+)?/g) ?? [];
  const set = new Set(matches.map((part) => part.replace(",", ".")));
  // Сроки в шаблонах действий и типовая норма IQ.
  for (const value of ["3", "6", "12", "30", "100"]) {
    set.add(value);
  }
  if (context.fit.percent !== null) {
    set.add(String(context.fit.percent));
  }
  const unknownPct = Math.round(context.fit.unknown_share * 100);
  if (Number.isFinite(unknownPct)) {
    set.add(String(unknownPct));
  }
  return set;
}

function _findUnknownNumbers(
  data: PositionReportAiPayload,
  allowed: Set<string>
): string[] {
  const blob = JSON.stringify(data);
  const matches = blob.match(/\d+(?:[.,]\d+)?/g) ?? [];
  const unknown: string[] = [];
  for (const match of matches) {
    const normalized = match.replace(",", ".");
    if (/^\d{1,2}$/.test(normalized)) {
      continue;
    }
    if (allowed.has(normalized) || allowed.has(match)) {
      continue;
    }
    if (!unknown.includes(normalized)) {
      unknown.push(normalized);
    }
  }
  return unknown;
}