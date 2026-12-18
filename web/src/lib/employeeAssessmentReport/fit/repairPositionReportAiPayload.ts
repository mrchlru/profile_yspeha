import type { PositionReportContext } from "@/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import type { PositionReportAiPayload } from "@/lib/employeeAssessmentReport/fit/positionReportAiSchema";
import { POSITION_REPORT_SCRUB_FRAGMENTS } from "@/lib/employeeAssessmentReport/fit/positionReportForbiddenTerms";
import {
  qualityStatusKeyFromContextStatus,
  qualityStatusTemplate,
} from "@/lib/employeeAssessmentReport/qualityStatusTemplates";

/**
 * Мягкая починка ответа ИИ перед жёсткой проверкой ТЗ 5.4:
 * вычистить методики/смягчители, убрать чужие id, дописать flaws.
 */
export function repairPositionReportAiPayload(
  payload: PositionReportAiPayload,
  context: PositionReportContext
): PositionReportAiPayload {
  const scrubbed = _mapPayloadStrings(payload, _scrubForbiddenText);
  const named = _mapPayloadStrings(scrubbed, (text) => _replaceInternalIds(text, context));
  const sanitized = _sanitizeRequirementRefs(named, context);
  return _ensureFlawCoverage(sanitized, context);
}

function _sanitizeRequirementRefs(
  payload: PositionReportAiPayload,
  context: PositionReportContext
): PositionReportAiPayload {
  const partialOrNotMet = new Set(
    context.requirements
      .filter((row) => row.status === "частично" || row.status === "не выполнено")
      .map((row) => row.id)
  );
  const metIds = new Set(
    context.requirements.filter((row) => row.status === "выполнено").map((row) => row.id)
  );
  const dutyIds = new Set(context.position.duty_groups.map((group) => group.id));

  return {
    ...payload,
    flaws: payload.flaws.map((flaw) => ({
      ...flaw,
      requirement_ids: flaw.requirement_ids.filter((id) => partialOrNotMet.has(id)),
      duty_refs: flaw.duty_refs.filter((id) => dutyIds.has(id)),
    })),
    strengths: payload.strengths.map((row) => ({
      ...row,
      requirement_ids: row.requirement_ids.filter((id) => metIds.has(id)),
    })),
  };
}

function _ensureFlawCoverage(
  payload: PositionReportAiPayload,
  context: PositionReportContext
): PositionReportAiPayload {
  const covered = new Set(payload.flaws.flatMap((flaw) => flaw.requirement_ids));
  const uncovered = context.requirements
    .filter((row) => row.status === "частично" || row.status === "не выполнено")
    .filter((row) => !covered.has(row.id));
  const extra = uncovered.slice(0, Math.max(0, 6 - payload.flaws.length)).map((row) => {
    const statusKey = qualityStatusKeyFromContextStatus(row.status) ?? "partial";
    const text = qualityStatusTemplate(row.quality, statusKey);
    return {
      title: text,
      short: text,
      requirement_ids: [row.id],
      duty_refs: [...row.duty_refs].filter((id) =>
        context.position.duty_groups.some((group) => group.id === id)
      ),
      data: row.result,
      impact: `Для обязанностей по качеству «${row.quality}» это снижает надёжность результата.`,
      action: "Проверить на практике в течение 3 месяцев.",
    };
  });
  const leftover = uncovered.slice(extra.length);
  const flaws = [...payload.flaws, ...extra].slice(0, 6);
  if (leftover.length === 0) {
    return extra.length === 0 ? payload : { ...payload, flaws };
  }
  if (flaws.length === 0) {
    return payload;
  }
  const last = flaws[flaws.length - 1]!;
  const merged = {
    ...last,
    requirement_ids: [...last.requirement_ids, ...leftover.map((row) => row.id)],
    data: [last.data, ...leftover.map((row) => `${row.quality}: ${row.result}`)].join(" "),
  };
  return { ...payload, flaws: [...flaws.slice(0, -1), merged] };
}

function _mapPayloadStrings(
  payload: PositionReportAiPayload,
  mapText: (text: string) => string
): PositionReportAiPayload {
  return {
    ...payload,
    summary: mapText(payload.summary),
    verdict_note: mapText(payload.verdict_note),
    psych_state: mapText(payload.psych_state),
    conditions: payload.conditions.map(mapText),
    flaws: payload.flaws.map((flaw) => ({
      ...flaw,
      title: mapText(flaw.title),
      short: mapText(flaw.short),
      data: mapText(flaw.data),
      impact: mapText(flaw.impact),
      action: mapText(flaw.action),
    })),
    strengths: payload.strengths.map((row) => ({
      ...row,
      title: mapText(row.title),
      text: mapText(row.text),
    })),
    motivation: {
      summary: mapText(payload.motivation.summary),
      works: mapText(payload.motivation.works),
      not_works: mapText(payload.motivation.not_works),
      must: mapText(payload.motivation.must),
    },
    missing: payload.missing.map((row) => ({
      ...row,
      why: mapText(row.why),
      what_to_pass: mapText(row.what_to_pass),
    })),
  };
}

function _scrubForbiddenText(text: string): string {
  let cleaned = text;
  for (const fragment of POSITION_REPORT_SCRUB_FRAGMENTS) {
    cleaned = _removeFragment(cleaned, fragment);
  }
  cleaned = cleaned
    .replace(/\s+([,.!;:?])/g, "$1")
    .replace(/^[,.\s:;!?-]+/u, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (cleaned.length === 0) {
    return text.trim();
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function _replaceInternalIds(text: string, context: PositionReportContext): string {
  let cleaned = text;
  for (const row of context.requirements) {
    cleaned = _replaceWholeId(cleaned, row.id, row.quality);
  }
  for (const group of context.position.duty_groups) {
    cleaned = _replaceWholeId(cleaned, group.id, group.title);
  }
  return cleaned.replace(/\s{2,}/g, " ").trim();
}

function _replaceWholeId(text: string, id: string, label: string): string {
  if (!id) {
    return text;
  }
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`\\b${escaped}\\b`, "giu"), label);
}

function _removeFragment(text: string, fragment: string): string {
  const escaped = fragment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `(^|[^\\p{L}\\p{N}_])${escaped}(?=$|[^\\p{L}\\p{N}_])`,
    "giu"
  );
  return text.replace(re, (match, lead: string) => lead);
}
