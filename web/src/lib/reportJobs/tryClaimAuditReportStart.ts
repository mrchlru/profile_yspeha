import { prisma } from "@/lib/prisma";

const STALE_LOCK_MS = 15 * 60 * 1000;

/**
 * Claim reportStartedAt для аудита: только один воркер запускает пайплайн.
 */
export async function tryClaimAuditReportStart(sessionId: string): Promise<boolean> {
  const now = new Date();
  const staleBefore = new Date(Date.now() - STALE_LOCK_MS);
  const existing = await prisma.auditSubmission.findUnique({
    where: { sessionId },
    select: { auditReport: true, reportStartedAt: true },
  });
  if (existing === null) {
    return false;
  }
  if (existing.auditReport !== null && existing.auditReport !== undefined) {
    return false;
  }
  if (
    existing.reportStartedAt !== null &&
    existing.reportStartedAt.getTime() >= staleBefore.getTime()
  ) {
    return false;
  }
  const claimed = await prisma.auditSubmission.updateMany({
    where: {
      sessionId,
      OR: [{ reportStartedAt: null }, { reportStartedAt: { lt: staleBefore } }],
    },
    data: { reportStartedAt: now },
  });
  return claimed.count === 1;
}
