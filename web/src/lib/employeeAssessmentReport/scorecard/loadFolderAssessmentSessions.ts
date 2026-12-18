import type { AuditAnswersMap } from "@/lib/audit/auditAnswers";
import { buildAuditAssesseeKey } from "@/lib/audit/auditAssesseeKey";
import { parseEmployeeFolderKey } from "@/lib/admin/employeeFolderKey";
import { inferAuditReportProfileFromStored } from "@/lib/admin/inferAuditReportProfileFromStored";
import { parseStoredAuditReportJson } from "@/lib/admin/buildEmployeeDashboardPreview";
import type { MaslachBurnoutAnswers } from "@/lib/burnout/maslachBurnoutQuestions";
import { extractStep4DataFromProfAnswers } from "@/lib/profSbEducation/buildProfSbEducationQuestionnaireBlocks";
import { computeProfSbScoreFromStep4 } from "@/lib/profSb/computeProfSbScoreFromStep4";
import {
  parseProfSbScoreSnapshot,
  type ProfSbScoreSnapshot,
} from "@/lib/profSb/profSbScoreTypes";
import { prisma } from "@/lib/prisma";
import type { Step4Data } from "@/lib/step4/step4Types";

export type FolderAssessmentSessionKind =
  | "audit_middle"
  | "audit_senior"
  | "burnout"
  | "prof_sb_education"
  | "screening";

export type FolderAssessmentSession = {
  sessionId: string;
  kind: FolderAssessmentSessionKind;
  completedAt: string;
  auditAnswers?: AuditAnswersMap;
  burnoutAnswers?: MaslachBurnoutAnswers;
  profSbScore?: ProfSbScoreSnapshot;
};

type ProfSbRow = {
  sessionId: string;
  createdAt: Date;
  profSbScore: unknown;
  answers?: unknown;
  consentRecordedAt?: Date;
};

/**
 * Загружает все сессии оценки по folderKey, от старых к новым (для динамики).
 */
export async function loadFolderAssessmentSessions(
  folderKey: string
): Promise<ReadonlyArray<FolderAssessmentSession>> {
  const parsed = parseEmployeeFolderKey(folderKey);
  if (!parsed) {
    return [];
  }

  const sessions: FolderAssessmentSession[] = [];

  if (parsed.kind === "candidate") {
    const folder = await prisma.candidateFolderRecord.findUnique({
      where: { folderKey: parsed.folderKey },
      select: { firstName: true, lastName: true },
    });
    const assessee = folder
      ? buildAuditAssesseeKey({ firstName: folder.firstName, lastName: folder.lastName })
      : null;

    const [auditRows, burnoutRows, profSbRows, screeningRows] = await Promise.all([
      prisma.auditSubmission.findMany({
        where: { candidateFolderKey: parsed.folderKey },
        orderBy: { createdAt: "asc" },
        select: {
          sessionId: true,
          createdAt: true,
          answers: true,
          auditReport: true,
        },
      }),
      prisma.burnoutSubmission.findMany({
        where: { candidateFolderKey: parsed.folderKey },
        orderBy: { createdAt: "asc" },
        select: { sessionId: true, createdAt: true, answers: true },
      }),
      prisma.profSbEducationSubmission.findMany({
        where: {
          OR: [
            { candidateFolderKey: parsed.folderKey },
            ...(assessee ? [{ assesseeKey: assessee.key }] : []),
          ],
        },
        orderBy: { createdAt: "asc" },
        select: {
          sessionId: true,
          createdAt: true,
          profSbScore: true,
          answers: true,
          consentRecordedAt: true,
        },
      }),
      prisma.screeningSubmission.findMany({
        where: { candidateFolderKey: parsed.folderKey },
        orderBy: { createdAt: "asc" },
        select: {
          sessionId: true,
          createdAt: true,
          profSbScore: true,
          step4Data: true,
          consentRecordedAt: true,
        },
      }),
    ]);

    _appendAuditSessions(sessions, auditRows, profSbRows);

    for (const row of burnoutRows) {
      sessions.push({
        sessionId: row.sessionId,
        kind: "burnout",
        completedAt: row.createdAt.toISOString(),
        burnoutAnswers: _coerceMaslachAnswers(row.answers),
      });
    }

    _appendStandaloneProfSbSessions(sessions, profSbRows, "prof_sb_education");
    _appendStandaloneProfSbSessions(
      sessions,
      screeningRows.map((row) => ({
        sessionId: row.sessionId,
        createdAt: row.createdAt,
        profSbScore: row.profSbScore,
        answers: { step4Data: row.step4Data },
        consentRecordedAt: row.consentRecordedAt,
      })),
      "screening"
    );
  } else {
    const [auditRows, profSbRows] = await Promise.all([
      prisma.auditSubmission.findMany({
        where: { assesseeKey: parsed.assesseeKey },
        orderBy: { createdAt: "asc" },
        select: {
          sessionId: true,
          createdAt: true,
          answers: true,
          auditReport: true,
        },
      }),
      prisma.profSbEducationSubmission.findMany({
        where: { assesseeKey: parsed.assesseeKey },
        orderBy: { createdAt: "asc" },
        select: {
          sessionId: true,
          createdAt: true,
          profSbScore: true,
          answers: true,
          consentRecordedAt: true,
        },
      }),
    ]);
    _appendAuditSessions(sessions, auditRows, profSbRows);
    _appendStandaloneProfSbSessions(sessions, profSbRows, "prof_sb_education");
  }

  sessions.sort(
    (a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt)
  );
  return sessions;
}

function _appendAuditSessions(
  sessions: FolderAssessmentSession[],
  auditRows: ReadonlyArray<{
    sessionId: string;
    createdAt: Date;
    answers: unknown;
    auditReport: unknown;
  }>,
  profSbRows: ReadonlyArray<ProfSbRow>
): void {
  const profSbBySession = new Map(
    profSbRows.map((row) => [row.sessionId, _resolveProfSbSnapshot(row)])
  );
  for (const row of auditRows) {
    const report = parseStoredAuditReportJson(row.auditReport);
    const profile = report ? inferAuditReportProfileFromStored(report) : "od_reserve";
    const kind: FolderAssessmentSessionKind =
      profile === "tu_management_chef" ? "audit_senior" : "audit_middle";
    const profSbScore = profSbBySession.get(row.sessionId) ?? undefined;
    sessions.push({
      sessionId: row.sessionId,
      kind,
      completedAt: row.createdAt.toISOString(),
      auditAnswers: row.answers as AuditAnswersMap,
      ...(profSbScore ? { profSbScore } : {}),
    });
  }
}

/**
 * Отдельные прохождения ПРОФ СБ / скрининга: sessionId не совпадает с аудитом.
 */
function _appendStandaloneProfSbSessions(
  sessions: FolderAssessmentSession[],
  rows: ReadonlyArray<ProfSbRow>,
  kind: "prof_sb_education" | "screening"
): void {
  const used = new Set(sessions.map((row) => row.sessionId));
  for (const row of rows) {
    if (used.has(row.sessionId)) {
      continue;
    }
    const snapshot = _resolveProfSbSnapshot(row);
    if (!snapshot) {
      continue;
    }
    sessions.push({
      sessionId: row.sessionId,
      kind,
      completedAt: row.createdAt.toISOString(),
      profSbScore: snapshot,
    });
  }
}

function _resolveProfSbSnapshot(row: ProfSbRow): ProfSbScoreSnapshot | null {
  const stored = parseProfSbScoreSnapshot(row.profSbScore);
  if (stored) {
    return stored;
  }
  const step4 = extractStep4DataFromProfAnswers(row.answers);
  if (!step4) {
    return null;
  }
  try {
    return computeProfSbScoreFromStep4(
      step4 as Step4Data,
      row.consentRecordedAt ?? row.createdAt
    );
  } catch {
    return null;
  }
}

function _coerceMaslachAnswers(raw: unknown): MaslachBurnoutAnswers | undefined {
  if (!raw || typeof raw !== "object") {
    return undefined;
  }
  const maslach =
    "maslach" in (raw as object)
      ? (raw as { maslach?: unknown }).maslach
      : raw;
  if (!maslach || typeof maslach !== "object") {
    return undefined;
  }
  return maslach as MaslachBurnoutAnswers;
}
