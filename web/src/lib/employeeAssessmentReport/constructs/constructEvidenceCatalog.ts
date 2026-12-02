import type { ConstructId } from "@/lib/employeeAssessmentReport/types/aiReportTypes";

/** evidence_id или префикс → конструкт (ТЗ §5.1). */
export const EVIDENCE_TO_CONSTRUCT: Readonly<Record<string, ConstructId>> = {
  "rukavishnikov.pi": "burnout",
  "rukavishnikov.lo": "burnout",
  "rukavishnikov.pm": "motivation",
  "rukavishnikov.ipv": "burnout",
  "rukavishnikov.worker_load": "burnout",
  "maslach.ee": "burnout",
  "maslach.dp": "burnout",
  "maslach.pa": "motivation",
  "kos.communication": "communication",
  "kos.organization": "leadership",
  "rotter.locus": "responsibility",
  "schubert.risk": "decisions_risk",
  "stress.sum": "stress",
};

/** Пары «близнецов» — порог расхождения 1 ступень (иначе 2). */
export const CONSTRUCT_TWIN_EVIDENCE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["rukavishnikov.pi", "maslach.ee"],
  ["rukavishnikov.lo", "maslach.dp"],
  ["rukavishnikov.pm", "maslach.pa"],
];

/**
 * Возвращает construct_id для evidence_id (точное или по префиксу thomas.*).
 */
export function resolveConstructForEvidence(evidenceId: string): ConstructId | null {
  const direct = EVIDENCE_TO_CONSTRUCT[evidenceId];
  if (direct) {
    return direct;
  }
  if (evidenceId.startsWith("thomas.")) {
    return "communication";
  }
  return null;
}