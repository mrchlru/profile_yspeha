import {
  QUALITY_DICTIONARY,
  type QualityDictionaryEntry,
} from "@/lib/employeeAssessmentReport/qualityDictionary";
import { UNMEASURED_QUALITIES } from "@/lib/employeeAssessmentReport/unmeasuredQualities";
import type { ScoreLevel } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

export type PositionEvidenceDictionaryEntry = {
  evidence_id: string;
  label: string;
  direction: QualityDictionaryEntry["direction"];
  allowed_levels?: ReadonlyArray<ScoreLevel>;
  /** Требование без измерения (evidence = null в профиле). */
  unmeasured?: boolean;
  recommendation?: string;
};

function _fromQuality(entry: QualityDictionaryEntry): PositionEvidenceDictionaryEntry {
  return {
    evidence_id: entry.evidence_id,
    label: entry.report_label,
    direction: entry.direction,
  };
}

/** Единый словарь для редактора и черновика ИИ — на базе qualityDictionary. */
export const POSITION_EVIDENCE_DICTIONARY: ReadonlyArray<PositionEvidenceDictionaryEntry> = [
  ...QUALITY_DICTIONARY.map(_fromQuality),
  ...UNMEASURED_QUALITIES.map((row) => ({
    evidence_id: row.id,
    label: row.report_label,
    direction: "neutral" as const,
    unmeasured: true,
    recommendation: row.recommendation,
  })),
];

const EVIDENCE_SET = new Set(
  POSITION_EVIDENCE_DICTIONARY.filter((row) => !row.unmeasured).map((row) => row.evidence_id)
);
const UNMEASURED_SET = new Set(
  POSITION_EVIDENCE_DICTIONARY.filter((row) => row.unmeasured).map((row) => row.evidence_id)
);

/** Проверяет evidence_id из измеряемого словаря. */
export function isKnownPositionEvidenceId(evidenceId: string): boolean {
  return EVIDENCE_SET.has(evidenceId);
}

export function isKnownOrUnmeasuredEvidenceId(evidenceId: string): boolean {
  return EVIDENCE_SET.has(evidenceId) || UNMEASURED_SET.has(evidenceId);
}

/** Текст словаря для промта ИИ. */
export function formatPositionEvidenceDictionaryForPrompt(): string {
  const measured = POSITION_EVIDENCE_DICTIONARY.filter((row) => !row.unmeasured)
    .map((e) => `- ${e.evidence_id}: ${e.label} (${e.direction})`)
    .join("\n");
  const unmeasured = UNMEASURED_QUALITIES.map(
    (row) =>
      `- (без измерения) ${row.report_label}: recommendation="${row.recommendation}"; evidence=null`
  ).join("\n");
  return `${measured}\n\nКачества без измерения:\n${unmeasured}`;
}
