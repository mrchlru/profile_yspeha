-- AlterTable
ALTER TABLE "audit_submission" ADD COLUMN IF NOT EXISTS "report_started_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE IF NOT EXISTS "report_job" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "kind" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "payload" JSONB,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "run_after" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMP(3),

    CONSTRAINT "report_job_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "report_job_kind_session_uidx" ON "report_job"("kind", "session_id");
CREATE INDEX IF NOT EXISTS "report_job_status_run_after_idx" ON "report_job"("status", "run_after");
