import type { PositionReportContext } from "@/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import type { PositionReportAiPayload } from "@/lib/employeeAssessmentReport/fit/positionReportAiSchema";

type LevelPolarity = "very_low" | "low" | "medium" | "high" | "very_high";

const LEVEL_PATTERNS: ReadonlyArray<{ re: RegExp; polarity: LevelPolarity }> = [
  { re: /очень\s+низк\w*/iu, polarity: "very_low" },
  { re: /очень\s+высок\w*|максимальн\w*/iu, polarity: "very_high" },
  { re: /ниже\s+средн\w*|сниженн\w*|низк\w*/iu, polarity: "low" },
  { re: /высок\w*|повышенн\w*/iu, polarity: "high" },
  { re: /средн\w*/iu, polarity: "medium" },
];

const RANK: Record<LevelPolarity, number> = {
  very_low: 0,
  low: 1,
  medium: 2,
  high: 3,
  very_high: 4,
};

/**
 * ТЗ 5.4.5: если рядом с названием качества есть слово уровня — сверить направление с контекстом.
 * Расхождения — предупреждения, не ошибки валидации.
 */
export function checkPositionReportLevelConsistency(input: {
  context: PositionReportContext;
  payload: PositionReportAiPayload;
}): string[] {
  const expected = _expectedLevels(input.context);
  if (expected.size === 0) {
    return [];
  }
  const blob = _payloadText(input.payload).toLowerCase();
  const words = blob.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const warnings: string[] = [];

  for (const [quality, expectedPolarity] of expected) {
    const qualityWords = quality.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    if (qualityWords.length === 0) {
      continue;
    }
    const hitIndex = _findPhraseIndex(words, qualityWords);
    if (hitIndex < 0) {
      continue;
    }
    const window = words.slice(
      Math.max(0, hitIndex - 6),
      Math.min(words.length, hitIndex + qualityWords.length + 6)
    );
    const windowText = window.join(" ");
    const found = _detectPolarity(windowText);
    if (!found) {
      continue;
    }
    if (!_sameDirection(expectedPolarity, found)) {
      warnings.push(
        `уровень у «${quality}»: в тексте «${found}», в данных «${expectedPolarity}»`
      );
    }
  }

  return warnings;
}

function _expectedLevels(context: PositionReportContext): Map<string, LevelPolarity> {
  const map = new Map<string, LevelPolarity>();
  for (const row of context.other_indicators) {
    const polarity = _detectPolarity(row.level) ?? _detectPolarity(row.value);
    if (polarity) {
      map.set(row.quality, polarity);
    }
  }
  for (const row of context.requirements) {
    const polarity = _detectPolarity(row.result) ?? _statusToPolarity(row.status);
    if (polarity) {
      map.set(row.quality, polarity);
    }
  }
  return map;
}

function _statusToPolarity(status: string): LevelPolarity | null {
  if (status === "выполнено") {
    return "high";
  }
  if (status === "частично") {
    return "medium";
  }
  if (status === "не выполнено") {
    return "low";
  }
  return null;
}

function _detectPolarity(text: string): LevelPolarity | null {
  const normalized = text.toLowerCase();
  for (const row of LEVEL_PATTERNS) {
    if (row.re.test(normalized)) {
      return row.polarity;
    }
  }
  return null;
}

function _sameDirection(expected: LevelPolarity, found: LevelPolarity): boolean {
  const delta = Math.abs(RANK[expected] - RANK[found]);
  return delta <= 1;
}

function _findPhraseIndex(words: ReadonlyArray<string>, phrase: ReadonlyArray<string>): number {
  for (let i = 0; i <= words.length - phrase.length; i += 1) {
    let ok = true;
    for (let j = 0; j < phrase.length; j += 1) {
      if (words[i + j] !== phrase[j]) {
        ok = false;
        break;
      }
    }
    if (ok) {
      return i;
    }
  }
  return -1;
}

function _payloadText(payload: PositionReportAiPayload): string {
  const parts = [
    payload.summary,
    payload.verdict_note,
    payload.psych_state,
    ...payload.flaws.flatMap((row) => [row.title, row.short, row.data, row.impact, row.action]),
    ...payload.strengths.flatMap((row) => [row.title, row.text]),
    ...payload.conditions,
  ];
  return parts.join(" ");
}
