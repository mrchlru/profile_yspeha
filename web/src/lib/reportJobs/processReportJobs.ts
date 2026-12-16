import { screeningServerLog } from "@/lib/logging/screeningServerLog";
import { shortSessionRef } from "@/lib/logging/screeningSessionRef";
import { prisma } from "@/lib/prisma";
import { runAuditReportJobFromSession } from "@/lib/reportJobs/runAuditReportJobFromSession";
import { runPositionFitReportJob } from "@/lib/reportJobs/runPositionFitReportJob";

export { tryClaimAuditReportStart } from "@/lib/reportJobs/tryClaimAuditReportStart";

const STALE_LOCK_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

type ClaimedJob = {
  id: string;
  kind: string;
  sessionId: string;
  attempts: number;
  payload: unknown;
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
    RETURNING id, kind, session_id AS "sessionId", attempts, payload
  `;
  return rows[0] ?? null;
}

async function _runJob(job: ClaimedJob): Promise<void> {
  const sessionRef = shortSessionRef(job.sessionId);
  try {
    if (job.kind === "audit") {
      const ok = await runAuditReportJobFromSession(job.sessionId);
      if (!ok) {
        throw new Error("audit_report_job_not_runnable");
      }
    } else if (job.kind === "position_fit") {
      const ok = await runPositionFitReportJob(job.payload);
      if (!ok) {
        throw new Error("position_fit_job_not_runnable");
      }
    } else {
      // Остальные kind: каркас до отдельных пайплайнов из очереди.
      screeningServerLog("report_job", "processed_mark_done_stub_kind", {
        jobId: job.id,
        kind: job.kind,
        sessionRef,
      });
    }
    await prisma.reportJob.update({
      where: { id: job.id },
      data: { status: "done", lockedAt: null, lastError: null },
    });
    screeningServerLog("report_job", "processed_done", {
      jobId: job.id,
      kind: job.kind,
      sessionRef,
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
