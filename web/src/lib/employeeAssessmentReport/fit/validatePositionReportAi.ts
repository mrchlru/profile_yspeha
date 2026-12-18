import type { PositionReportContext } from "@/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import { checkPositionReportLevelConsistency } from "@/lib/employeeAssessmentReport/fit/checkPositionReportLevelConsistency";
import { normalizePositionReportAiJson } from "@/lib/employeeAssessmentReport/fit/normalizePositionReportAiJson";
import {
  positionReportAiSchema,
  type PositionReportAiPayload,
} from "@/lib/employeeAssessmentReport/fit/positionReportAiSchema";
import { POSITION_REPORT_HARD_FAIL_FRAGMENTS } from "@/lib/employeeAssessmentReport/fit/positionReportForbiddenTerms";
import { repairPositionReportAiPayload } from "@/lib/employeeAssessmentReport/fit/repairPositionReportAiPayload";

export type PositionReportValidationIssue = {
  code: string;
  message: string;
};

const INTERNAL_ID_RE = /\b(?:r|d)_[a-z0-9_]+\b/giu;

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
  for (const fragment of POSITION_REPORT_HARD_FAIL_FRAGMENTS) {
    if (_textHasStopFragment(blob, fragment)) {
      issues.push({ code: "stop_word", message: `запрещённое слово: ${fragment}` });
    }
  }

  for (const hit of _findInternalIdsInUserText(data)) {
    issues.push({
      code: "internal_id",
      message: `внутренний id в тексте: ${hit}`,
    });
  }

  for (const mismatch of _findRequirementTypeMismatches(data, input.context)) {
    issues.push({
      code: "requirement_type_mismatch",
      message: mismatch,
    });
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

/**
 * Внутренние id (r_*, d_*) запрещены в пользовательском тексте;
 * массивы requirement_ids / duty_refs не проверяем.
 */
function _findInternalIdsInUserText(data: PositionReportAiPayload): string[] {
  const texts: string[] = [
    data.summary,
    data.verdict_note,
    data.psych_state,
    ...data.conditions,
    data.motivation.summary,
    data.motivation.works,
    data.motivation.not_works,
    data.motivation.must,
  ];
  for (const flaw of data.flaws) {
    texts.push(flaw.title, flaw.short, flaw.data, flaw.impact, flaw.action);
  }
  for (const strength of data.strengths) {
    texts.push(strength.title, strength.text);
  }
  for (const missing of data.missing) {
    texts.push(missing.why, missing.what_to_pass);
  }
  const found: string[] = [];
  for (const text of texts) {
    for (const match of text.matchAll(INTERNAL_ID_RE)) {
      const id = match[0];
      if (!found.includes(id)) {
        found.push(id);
      }
    }
  }
  return found;
}

/**
 * Тип требования (обязательное/желательное) в тексте должен совпадать с профилем.
 */
function _findRequirementTypeMismatches(
  data: PositionReportAiPayload,
  context: PositionReportContext
): string[] {
  const issues: string[] = [];
  const byId = new Map(context.requirements.map((row) => [row.id, row]));
  const byQuality = new Map(
    context.requirements.map((row) => [row.quality.toLowerCase(), row])
  );

  for (const flaw of data.flaws) {
    const blob = `${flaw.title} ${flaw.short} ${flaw.data} ${flaw.impact} ${flaw.action}`;
    const mentionedType = _extractMentionedType(blob);
    if (!mentionedType) {
      continue;
    }
    for (const reqId of flaw.requirement_ids) {
      const req = byId.get(reqId);
      if (!req) {
        continue;
      }
      if (req.type !== mentionedType) {
        issues.push(
          `flaw «${flaw.title}»: в тексте «${mentionedType}», в профиле «${req.type}» (${req.quality})`
        );
      }
    }
  }

  const allText = [
    data.summary,
    data.verdict_note,
    ...data.flaws.flatMap((flaw) => [flaw.title, flaw.short, flaw.data, flaw.impact, flaw.action]),
    ...data.strengths.flatMap((row) => [row.title, row.text]),
  ].join("\n");

  for (const req of context.requirements) {
    const quality = req.quality;
    if (quality.length < 4) {
      continue;
    }
    const re = new RegExp(
      `${_escapeRegExp(quality)}[^\\n.]{0,40}(обязательн\\w*|желательн\\w*)`,
      "iu"
    );
    const match = allText.match(re);
    if (!match?.[1]) {
      continue;
    }
    const mentioned = match[1].toLowerCase().startsWith("обязатель")
      ? "обязательное"
      : "желательное";
    if (mentioned !== req.type) {
      issues.push(
        `для «${quality}» в тексте «${mentioned}», в профиле «${req.type}»`
      );
    }
  }

  // Strengths: если в тексте указан тип — сверить с первым requirement_id.
  for (const strength of data.strengths) {
    const mentionedType = _extractMentionedType(`${strength.title} ${strength.text}`);
    if (!mentionedType) {
      continue;
    }
    for (const reqId of strength.requirement_ids) {
      const req = byId.get(reqId) ?? byQuality.get(strength.title.toLowerCase());
      if (req && req.type !== mentionedType) {
        issues.push(
          `strength «${strength.title}»: в тексте «${mentionedType}», в профиле «${req.type}»`
        );
      }
    }
  }

  return issues;
}

function _extractMentionedType(text: string): "обязательное" | "желательное" | null {
  if (/обязательн/i.test(text)) {
    return "обязательное";
  }
  if (/желательн/i.test(text)) {
    return "желательное";
  }
  return null;
}

function _escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function _collectContextNumbers(context: PositionReportContext): Set<string> {
  const raw = JSON.stringify(context);
  const matches = raw.match(/\d+(?:[.,]\d+)?/g) ?? [];
  const set = new Set(matches.map((part) => part.replace(",", ".")));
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
