import type { AuditAnswersMap, AuditStepAnswers } from "@/lib/audit/auditAnswers";

/**
 * Эвристики качества ответов (ТЗ §5, §5.1).
 */
export function detectAnswerQualityFlags(
  auditAnswers: AuditAnswersMap | undefined
): string[] {
  if (!auditAnswers) {
    return [];
  }

  const flags: string[] = [];

  if (_hasStraightLining(auditAnswers[19])) {
    flags.push("straight_lining");
  }
  if (_hasStraightLiningLikert(auditAnswers[25])) {
    flags.push("straight_lining");
  }
  if (_hasSocialDesirability(auditAnswers)) {
    flags.push("social_desirability");
  }

  return [...new Set(flags)];
}

function _hasStraightLining(step: AuditStepAnswers | undefined): boolean {
  if (!step) {
    return false;
  }
  const values = Object.values(step).filter((v): v is string => typeof v === "string");
  if (values.length < 30) {
    return false;
  }
  return _dominantShare(values) >= 0.85;
}

function _hasStraightLiningLikert(step: AuditStepAnswers | undefined): boolean {
  if (!step) {
    return false;
  }
  const values = Object.values(step)
    .map((v) => (typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN))
    .filter((n) => Number.isFinite(n));
  if (values.length < 18) {
    return false;
  }
  return _dominantShare(values.map(String)) >= 0.8;
}

function _dominantShare(values: ReadonlyArray<string>): number {
  const counts = new Map<string, number>();
  for (const v of values) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const max = Math.max(...counts.values());
  return max / values.length;
}

/**
 * Слишком «идеальные» ответы: низкий риск + внутренний локус + высокая ПМ одновременно в сырых ответах.
 */
function _hasSocialDesirability(answers: AuditAnswersMap): boolean {
  const step5 = answers[5];
  const step8 = answers[8];
  const step19 = answers[19];

  if (!step5 || !step8 || !step19) {
    return false;
  }

  const riskAnswers = Object.values(step5).filter((v) => typeof v === "number");
  const allLowRisk = riskAnswers.length >= 20 && riskAnswers.every((v) => v <= 0);

  let internalPairs = 0;
  let extPairs = 0;
  for (let i = 1; i <= 29; i += 1) {
    const raw = step8[`q${String(i)}`];
    if (raw === "a") {
      internalPairs += 1;
    } else if (raw === "b") {
      extPairs += 1;
    }
  }
  const internalDominant = internalPairs > extPairs + 5;

  const freq = Object.values(step19).filter((v): v is string => typeof v === "string");
  const neverShare =
    freq.length >= 50 && freq.filter((v) => v === "never").length / freq.length >= 0.7;

  return allLowRisk && internalDominant && neverShare;
}