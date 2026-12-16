import type { ProfSbBlocks, ProfSbResult } from "@/lib/profSb/computeProfSbScore";

export const PROF_SB_METHOD_VERSION = "PROF_SB_2026" as const;

/** Сохранённый результат подсчёта «Проф СБ» (JSON в БД). */
export type ProfSbScoreSnapshot = ProfSbResult & {
  methodVersion: typeof PROF_SB_METHOD_VERSION;
  computedAt: string;
  /** Образование × блоки 3–7 (без «Окружения»), для соответствия должности (ТЗ 0.5.4). */
  profSbTotalJob: number;
};

/**
 * Собирает снимок для сохранения из результата `computeProfSbScore`.
 */
export function buildProfSbScoreSnapshot(
  result: ProfSbResult,
  computedAt: Date
): ProfSbScoreSnapshot {
  const profSbTotalJob = _computeProfSbTotalJob(result.education, result.blocks);
  return {
    ...result,
    methodVersion: PROF_SB_METHOD_VERSION,
    computedAt: computedAt.toISOString(),
    profSbTotalJob,
  };
}

export function parseProfSbScoreSnapshot(raw: unknown): ProfSbScoreSnapshot | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const row = raw as Record<string, unknown>;
  if (row.methodVersion !== PROF_SB_METHOD_VERSION) {
    return null;
  }
  if (typeof row.profSb !== "number" || typeof row.education !== "number") {
    return null;
  }
  return row as ProfSbScoreSnapshot;
}

function _computeProfSbTotalJob(education: number, blocks: ProfSbBlocks): number {
  return (
    education *
    blocks.specialExperience *
    blocks.management *
    blocks.professionalExperience *
    blocks.marginality *
    blocks.ageTenure
  );
}