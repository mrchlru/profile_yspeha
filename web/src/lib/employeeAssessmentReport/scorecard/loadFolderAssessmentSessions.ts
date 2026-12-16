import type { AuditAnswersMap } from "@/lib/audit/auditAnswers";
import { parseEmployeeFolderKey } from "@/lib/admin/employeeFolderKey";
import { inferAuditReportProfileFromStored } from "@/lib/admin/inferAuditReportProfileFromStored";
import { parseStoredAuditReportJson } from "@/lib/admin/buildEmployeeDashboardPreview";
import type { MaslachBurnoutAnswers } from "@/lib/burnout/maslachBurnoutQuestions";
import {
  parseProfSbScoreSnapshot,
  type ProfSbScoreSnapshot,
} from "@/lib/profSb/profSbScoreTypes";
import { prisma } from "@/lib/prisma";

export type FolderAssessmentSessionKind = "audit_middle" | "audit_senior" | "burnout";

export type FolderAssessmentSession = {
  sessionId: string;
  kind: FolderAssessmentSessionKind;
  completedAt: string;
  auditAnswers?: AuditAnswersMap;
  burnoutAnswers?: MaslachBurnoutAnswers;
  profSbScore?: ProfSbScoreSnapshot;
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
    const [auditRows, burnoutRows, profSbRows] = await Promise.all([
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
        where: { candidateFolderKey: parsed.folderKey },
        orderBy: { createdAt: "asc" },
        select: { sessionId: true, createdAt: true, profSbScore: true },
      }),
    ]);

    const profSbBySession = new Map(
      profSbRows.map((row) => [row.sessionId, parseProfSbScoreSnapshot(row.profSbScore)])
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

    for (const row of burnoutRows) {
      sessions.push({
        sessionId: row.sessionId,
        kind: "burnout",
        completedAt: row.createdAt.toISOString(),
        burnoutAnswers: _coerceMaslachAnswers(row.answers),
      });
    }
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
        select: { sessionId: true, profSbScore: true },
      }),
    ]);
    const profSbBySession = new Map(
      profSbRows.map((row) => [row.sessionId, parseProfSbScoreSnapshot(row.profSbScore)])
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

  sessions.sort(
    (a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt)
  );
  return sessions;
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