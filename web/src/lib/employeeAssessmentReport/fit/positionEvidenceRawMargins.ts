/**
 * Ширина «одного уровня» для частичного выполнения raw-требований (ТЗ 2.5 / этап 4).
 */
const DEFAULT_RAW_PARTIAL_MARGIN = 5;

const RAW_PARTIAL_MARGIN_BY_EVIDENCE: Record<string, number> = {
  "cfit.iq": 15,
  "kos.communication": 0.1,
  "kos.organization": 0.1,
  "rukavishnikov.PI": 8,
  "rukavishnikov.LO": 8,
  "rukavishnikov.PM": 8,
  "rukavishnikov.IZR": 10,
  "profsb.total": 5,
  "profsb.total_job": 5,
  "profsb.education": 5,
  "profsb.experience": 5,
  "derived.iq_plus_profsb": 15,
  "logic.sum": 5,
};

/** Допуск для статуса «частично» при сравнении сырого балла с порогом. */
export function positionEvidenceRawPartialMargin(evidenceId: string): number {
  return RAW_PARTIAL_MARGIN_BY_EVIDENCE[evidenceId] ?? DEFAULT_RAW_PARTIAL_MARGIN;
}

/** Текст предупреждения для отчёта по флагам ScoreCard. */
export function formatScorecardQualityWarning(flags: ReadonlyArray<string>): string | null {
  if (flags.length === 0) {
    return null;
  }
  const labels: string[] = [];
  if (flags.includes("incomplete")) {
    labels.push("неполные ответы");
  }
  if (flags.includes("same_answer_pattern")) {
    labels.push("однотипные ответы");
  }
  if (flags.includes("items_not_shown")) {
    labels.push("показаны не все задания");
  }
  if (flags.includes("straight_lining")) {
    labels.push("подозрение на прямолинейные ответы");
  }
  if (labels.length === 0) {
    return `Флаги качества данных: ${flags.join(", ")}`;
  }
  return `Качество данных: ${labels.join("; ")}`;
}