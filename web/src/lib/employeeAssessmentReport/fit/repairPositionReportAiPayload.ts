import type { PositionReportContext } from "@/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import type { PositionReportAiPayload } from "@/lib/employeeAssessmentReport/fit/positionReportAiSchema";
import {
  qualityStatusKeyFromContextStatus,
  qualityStatusTemplate,
} from "@/lib/employeeAssessmentReport/qualityStatusTemplates";

/** Без \\b: в JS граница слова не видит кириллицу. */
const HEDGE_RE =
  /(?:^|[^\p{L}\p{N}_])(?:возможно|вероятно|может быть|не исключено|скорее всего|предположительно)(?=$|[^\p{L}\p{N}_])/giu;

/**
 * Мягкая починка ответа ИИ перед жёсткой проверкой ТЗ 5.4:
 * убрать смягчители и дописать flaws для partial/not_met без ссылки.
 */
export function repairPositionReportAiPayload(
  payload: PositionReportAiPayload,
  context: PositionReportContext
): PositionReportAiPayload {
  const scrubbed = _scrubHedgesInPayload(payload);
  return _ensureFlawCoverage(scrubbed, context);
}

function _ensureFlawCoverage(
  payload: PositionReportAiPayload,
  context: PositionReportContext
): PositionReportAiPayload {
  const covered = new Set(payload.flaws.flatMap((flaw) => flaw.requirement_ids));
  const extra = context.requirements
    .filter((row) => row.status === "частично" || row.status === "не выполнено")
    .filter((row) => !covered.has(row.id))
    .slice(0, Math.max(0, 6 - payload.flaws.length))
    .map((row) => {
      const statusKey = qualityStatusKeyFromContextStatus(row.status) ?? "partial";
      const text = qualityStatusTemplate(row.quality, statusKey);
      return {
        title: text,
        short: text,
        requirement_ids: [row.id],
        duty_refs: [...row.duty_refs],
        data: row.result,
        impact: `Для обязанностей по качеству «${row.quality}» это снижает надёжность результата.`,
        action: "Проверить на практике в течение 3 месяцев.",
      };
    });

  if (extra.length === 0) {
    return payload;
  }
  return { ...payload, flaws: [...payload.flaws, ...extra].slice(0, 6) };
}

function _scrubHedgesInPayload(payload: PositionReportAiPayload): PositionReportAiPayload {
  return {
    ...payload,
    summary: _scrubHedges(payload.summary),
    verdict_note: _scrubHedges(payload.verdict_note),
    psych_state: _scrubHedges(payload.psych_state),
    conditions: payload.conditions.map(_scrubHedges),
    flaws: payload.flaws.map((flaw) => ({
      ...flaw,
      title: _scrubHedges(flaw.title),
      short: _scrubHedges(flaw.short),
      data: _scrubHedges(flaw.data),
      impact: _scrubHedges(flaw.impact),
      action: _scrubHedges(flaw.action),
    })),
    strengths: payload.strengths.map((row) => ({
      ...row,
      title: _scrubHedges(row.title),
      text: _scrubHedges(row.text),
    })),
    motivation: {
      summary: _scrubHedges(payload.motivation.summary),
      works: _scrubHedges(payload.motivation.works),
      not_works: _scrubHedges(payload.motivation.not_works),
      must: _scrubHedges(payload.motivation.must),
    },
    missing: payload.missing.map((row) => ({
      ...row,
      why: _scrubHedges(row.why),
      what_to_pass: _scrubHedges(row.what_to_pass),
    })),
  };
}

function _scrubHedges(text: string): string {
  const cleaned = text
    .replace(HEDGE_RE, (match) => {
      const lead = match.charAt(0);
      return /[\p{L}\p{N}_]/u.test(lead) ? lead : "";
    })
    .replace(/\s+([,.!;:?])/g, "$1")
    .replace(/^[,.\s:;!?-]+/u, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (cleaned.length === 0) {
    return text.trim();
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}
