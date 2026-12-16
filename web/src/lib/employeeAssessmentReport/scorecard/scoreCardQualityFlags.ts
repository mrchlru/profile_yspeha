import type { AuditStepAnswers } from "@/lib/audit/auditAnswers";

/**
 * Все ответы в шаге одинаковы (для блоков ≥ minQuestions).
 */
export function detectSameAnswerPattern(
  answers: AuditStepAnswers | undefined,
  minQuestions: number
): boolean {
  if (!answers) {
    return false;
  }
  const values: string[] = [];
  for (const key of Object.keys(answers)) {
    if (!/^q\d+$/.test(key)) {
      continue;
    }
    const raw = answers[key];
    if (raw === null || raw === undefined || raw === "") {
      continue;
    }
    values.push(String(raw));
  }
  if (values.length < minQuestions) {
    return false;
  }
  const first = values[0];
  return values.every((v) => v === first);
}

/**
 * В ключе больше заданий, чем фактически показано кандидату.
 */
export function detectItemsNotShown(shownCount: number, scorableCount: number): boolean {
  return scorableCount > 0 && shownCount > 0 && shownCount < scorableCount;
}

export function buildStandardQualityFlags(input: {
  sameAnswerPattern?: boolean;
  itemsNotShown?: boolean;
  incomplete?: boolean;
}): string[] {
  const flags: string[] = [];
  if (input.sameAnswerPattern) {
    flags.push("same_answer_pattern");
  }
  if (input.itemsNotShown) {
    flags.push("items_not_shown");
  }
  if (input.incomplete) {
    flags.push("incomplete");
  }
  return flags;
}