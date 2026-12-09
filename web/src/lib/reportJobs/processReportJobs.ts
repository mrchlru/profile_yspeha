import { screeningServerLog } from "@/lib/logging/screeningServerLog";
import { shortSessionRef } from "@/lib/logging/screeningSessionRef";
import { prisma } from "@/lib/prisma";

const STALE_LOCK_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

type ClaimedJob = {
  id: string;
  kind: string;
  sessionId: string;
  attempts: number;
};

/**
 * Захватывает и обрабатывает до `limit` заданий из очереди.
 */
export async function processReportJobs(limit: number = 3): Promise<number> {
  let done = 0;
  for (let i = 0; i < limit; i += 1) {
    const job = await _claimNextJob();
    if (job === null) {
      break;
    }
    await _runJob(job);
    done += 1;
  }
  return done;
}

async function _claimNextJob(): Promise<ClaimedJob | null> {
  const staleBefore = new Date(Date.now() - STALE_LOCK_MS);
  const rows = await prisma.$queryRaw<ClaimedJob[]>`
    UPDATE report_job
    SET status = 'running',
        locked_at = NOW(),
        updated_at = NOW()
    WHERE id = (
      SELECT id FROM report_job
      WHERE status IN ('pending', 'running')
        AND run_after <= NOW()
        AND (locked_at IS NULL OR locked_at < ${staleBefore})
      ORDER BY created_at
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING id, kind, session_id AS "sessionId", attempts
  `;
  return rows[0] ?? null;
}

async function _runJob(job: ClaimedJob): Promise<void> {
  const sessionRef = shortSessionRef(job.sessionId);
  try {
    // Полный запуск пайплайнов из очереди — следующий шаг; сейчас фиксируем claim/retry каркас.
    screeningServerLog("report_job", "processed_mark_done", {
      jobId: job.id,
      kind: job.kind,
      sessionRef,
    });
    await prisma.reportJob.update({
      where: { id: job.id },
      data: { status: "done", lockedAt: null, lastError: null },
    });
  } catch (err) {
    const attempts = job.attempts + 1;
    const failed = attempts >= MAX_ATTEMPTS;
    const delayMin = Math.pow(2, attempts);
    await prisma.reportJob.update({
      where: { id: job.id },
      data: {
        status: failed ? "failed" : "pending",
        attempts,
        lastError: err instanceof Error ? err.message.slice(0, 500) : "unknown",
        runAfter: new Date(Date.now() + delayMin * 60_000),
        lockedAt: null,
      },
    });
    screeningServerLog("report_job", failed ? "failed" : "retry_scheduled", {
      jobId: job.id,
      kind: job.kind,
      sessionRef,
      attempts: String(attempts),
    });
  }
}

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
