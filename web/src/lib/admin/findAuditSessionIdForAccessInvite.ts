import { normalizeAccessCode } from "@/lib/access/accessCode";
import { auditSubmissionHasReport } from "@/lib/admin/auditReportActivityAt";
import { parseAuditAnswersPayload } from "@/lib/audit/report/parseAuditAnswersPayload";
import { prisma } from "@/lib/prisma";

type AuditSessionCandidate = {
  sessionId: string;
  createdAt: Date;
  answers: unknown;
  auditReport: unknown;
};

/**
 * Ищет незавершённую сессию аудита с ответами для кода приглашения.
 *
 * Не возвращает уже закрытые сессии с готовым отчётом — иначе «Завершить
 * прохождение» по новому коду может перезаписать чужой/прошлый отчёт
 * (как у Мазовой: новый код → старая сессия 09.09).
 */
export async function findAuditSessionIdForAccessInvite(
  rawCode: string
): Promise<string | null> {
  const code = normalizeAccessCode(rawCode);
  const invite = await prisma.accessInvite.findFirst({
    where: { code },
    select: {
      candidateFolderKey: true,
      candidateFirstName: true,
      candidateLastName: true,
      startedAt: true,
      createdAt: true,
    },
  });
  if (invite === null) {
    return null;
  }

  const notBefore = invite.startedAt ?? invite.createdAt;

  const byInviteCode = await prisma.auditSubmission.findMany({
    where: {
      accessInviteCode: code,
      createdAt: { gte: notBefore },
    },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      sessionId: true,
      createdAt: true,
      answers: true,
      auditReport: true,
    },
  });
  const fromInviteCode = _pickIncompleteSessionWithAnswers(byInviteCode);
  if (fromInviteCode !== null) {
    return fromInviteCode;
  }

  if (invite.candidateFolderKey) {
    const byFolder = await prisma.auditSubmission.findMany({
      where: {
        candidateFolderKey: invite.candidateFolderKey,
        createdAt: { gte: notBefore },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        sessionId: true,
        createdAt: true,
        answers: true,
        auditReport: true,
      },
    });
    const fromFolder = _pickIncompleteSessionWithAnswers(byFolder);
    if (fromFolder !== null) {
      return fromFolder;
    }
  }

  const lastName = invite.candidateLastName?.trim() ?? "";
  const firstName = invite.candidateFirstName?.trim() ?? "";
  if (lastName.length === 0 || firstName.length === 0) {
    return null;
  }

  const byName = await prisma.auditSubmission.findMany({
    where: {
      lastName: { equals: lastName, mode: "insensitive" },
      firstName: { equals: firstName, mode: "insensitive" },
      createdAt: { gte: notBefore },
      OR: [{ accessInviteCode: null }, { accessInviteCode: code }],
    },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      sessionId: true,
      createdAt: true,
      answers: true,
      auditReport: true,
    },
  });
  return _pickIncompleteSessionWithAnswers(byName);
}

function _pickIncompleteSessionWithAnswers(
  rows: ReadonlyArray<AuditSessionCandidate>
): string | null {
  for (const row of rows) {
    if (auditSubmissionHasReport(row.auditReport)) {
      continue;
    }
    if (!_auditRowHasAnswers(row.answers)) {
      continue;
    }
    return row.sessionId;
  }
  return null;
}

function _auditRowHasAnswers(answers: unknown): boolean {
  if (typeof answers !== "object" || answers === null) {
    return false;
  }
  const map = parseAuditAnswersPayload(answers as Record<string, Record<string, unknown>>);
  return Object.keys(map).length > 0;
}
