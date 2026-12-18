import {
  buildPositionFitMainReportBlock,
  type PositionFitMainReportBlock,
} from "@/lib/employeeAssessmentReport/fit/buildPositionFitMainReportBlock";
import { computeLivePositionFitScore } from "@/lib/employeeAssessmentReport/fit/computeLivePositionFitScore";
import { prisma } from "@/lib/prisma";

/**
 * Оценка пригодности для основного отчёта: актуальный расчёт по папке.
 */
export async function loadPositionFitMainReportBlock(
  folderKey: string
): Promise<PositionFitMainReportBlock | null> {
  try {
    const versionId = await _resolvePositionProfileVersionId(folderKey);
    if (!versionId) {
      return null;
    }
    const live = await computeLivePositionFitScore({
      folderKey,
      positionProfileVersionId: versionId,
    });
    if (!live) {
      return null;
    }
    return buildPositionFitMainReportBlock({
      fit: live.fit,
      profile: live.profileV2,
    });
  } catch {
    return null;
  }
}

/**
 * То же по сессии аудита (папка кандидата или audit:ФИ).
 */
export async function loadPositionFitMainReportBlockForAuditSession(
  sessionId: string
): Promise<PositionFitMainReportBlock | null> {
  try {
    const row = await prisma.auditSubmission.findUnique({
      where: { sessionId },
      select: {
        candidateFolderKey: true,
        assesseeKey: true,
      },
    });
    if (!row) {
      return null;
    }
    const folderKey = row.candidateFolderKey ?? (row.assesseeKey ? `audit:${row.assesseeKey}` : null);
    if (!folderKey) {
      return null;
    }
    return loadPositionFitMainReportBlock(folderKey);
  } catch {
    return null;
  }
}

async function _resolvePositionProfileVersionId(folderKey: string): Promise<string | null> {
  const latestReport = await prisma.positionFitReport.findFirst({
    where: { folderKey },
    orderBy: { createdAt: "desc" },
    select: { positionProfileVersionId: true },
  });
  if (latestReport?.positionProfileVersionId) {
    return latestReport.positionProfileVersionId;
  }
  const invite = await prisma.accessInvite.findFirst({
    where: {
      positionProfileVersionId: { not: null },
      OR: [{ candidateFolderKey: folderKey }, { code: folderKey }],
    },
    orderBy: { createdAt: "desc" },
    select: { positionProfileVersionId: true },
  });
  if (invite?.positionProfileVersionId) {
    return invite.positionProfileVersionId;
  }
  return _resolveVersionFromAuditInvites(folderKey);
}

async function _resolveVersionFromAuditInvites(folderKey: string): Promise<string | null> {
  const submissions = await prisma.auditSubmission.findMany({
    where: folderKey.startsWith("candidate:")
      ? { candidateFolderKey: folderKey }
      : folderKey.startsWith("audit:")
        ? { assesseeKey: folderKey.slice("audit:".length) }
        : { sessionId: folderKey },
    orderBy: { createdAt: "desc" },
    take: 8,
    select: { accessInviteCode: true },
  });
  const codes = submissions
    .map((row) => row.accessInviteCode)
    .filter((code): code is string => Boolean(code));
  if (codes.length === 0) {
    return null;
  }
  const invite = await prisma.accessInvite.findFirst({
    where: {
      code: { in: codes },
      positionProfileVersionId: { not: null },
    },
    orderBy: { createdAt: "desc" },
    select: { positionProfileVersionId: true },
  });
  return invite?.positionProfileVersionId ?? null;
}
