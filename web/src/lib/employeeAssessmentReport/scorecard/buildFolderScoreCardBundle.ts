import { loadFolderAssessmentSessions } from "@/lib/employeeAssessmentReport/scorecard/loadFolderAssessmentSessions";
import { appendDerivedIqProfSbScorecards } from "@/lib/employeeAssessmentReport/scorecard/appendDerivedIqProfSbScorecard";
import { buildMethodScoreCardsForSession } from "@/lib/employeeAssessmentReport/scorecard/buildMethodScoreCards";
import { METHODS_REGISTRY_VERSION } from "@/lib/employeeAssessmentReport/scorecard/methodsRegistry";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";
import { parseEmployeeFolderKey } from "@/lib/admin/employeeFolderKey";
import { prisma } from "@/lib/prisma";

export type FolderScoreCardBundle = {
  folderKey: string;
  personDisplayName: string;
  registryVersion: typeof METHODS_REGISTRY_VERSION;
  sessions: ReadonlyArray<{
    sessionId: string;
    kind: string;
    completedAt: string;
  }>;
  /** Последний замер по каждой method_id. */
  current: ReadonlyArray<ScoreCard>;
  /** Предыдущие замеры (для динамики). */
  history: ReadonlyArray<ScoreCard>;
  all: ReadonlyArray<ScoreCard>;
};

/**
 * Собирает ScoreCard по всем сессиям папки (ТЗ §3, шаг 1–2).
 */
export async function buildFolderScoreCardBundle(
  folderKey: string
): Promise<FolderScoreCardBundle | null> {
  const trimmed = folderKey.trim();
  if (!trimmed) {
    return null;
  }

  const sessions = await loadFolderAssessmentSessions(trimmed);
  if (sessions.length === 0) {
    return null;
  }

  const all: ScoreCard[] = [];
  for (const session of sessions) {
    const cards = buildMethodScoreCardsForSession({
      sessionId: session.sessionId,
      completedAt: session.completedAt,
      auditAnswers: session.auditAnswers,
      burnoutAnswers: session.burnoutAnswers,
      profSbScore: session.profSbScore ?? null,
    });
    all.push(...cards);
  }

  const { current: rawCurrent, history } = _splitCurrentAndHistory(all);
  const current = appendDerivedIqProfSbScorecards(rawCurrent);
  const displayName = await _resolveDisplayName(trimmed);

  return {
    folderKey: trimmed,
    personDisplayName: displayName,
    registryVersion: METHODS_REGISTRY_VERSION,
    sessions: sessions.map((s) => ({
      sessionId: s.sessionId,
      kind: s.kind,
      completedAt: s.completedAt,
    })),
    current,
    history,
    all,
  };
}

function _splitCurrentAndHistory(cards: ReadonlyArray<ScoreCard>): {
  current: ScoreCard[];
  history: ScoreCard[];
} {
  const byKey = new Map<string, ScoreCard[]>();
  for (const card of cards) {
    const key = `${card.method_id}`;
    const list = byKey.get(key) ?? [];
    list.push(card);
    byKey.set(key, list);
  }

  const current: ScoreCard[] = [];
  const history: ScoreCard[] = [];

  for (const list of byKey.values()) {
    const sorted = [...list].sort(
      (a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at)
    );
    const latest = sorted[0];
    if (latest) {
      current.push(latest);
    }
    history.push(...sorted.slice(1));
  }

  current.sort((a, b) => a.method_id.localeCompare(b.method_id));
  history.sort((a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at));

  return { current, history };
}

async function _resolveDisplayName(folderKey: string): Promise<string> {
  const parsed = parseEmployeeFolderKey(folderKey);
  if (parsed?.kind === "candidate") {
    const row = await prisma.candidateFolderRecord.findUnique({
      where: { folderKey: parsed.folderKey },
      select: { lastName: true, firstName: true, middleName: true },
    });
    if (row) {
      return [row.lastName, row.firstName, row.middleName]
        .filter((p) => p && p.trim())
        .join(" ")
        .trim();
    }
  }
  return folderKey;
}