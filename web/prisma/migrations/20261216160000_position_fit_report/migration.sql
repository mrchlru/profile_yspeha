-- CreateTable
CREATE TABLE "position_fit_report" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "folder_key" TEXT NOT NULL,
    "session_ids" JSONB NOT NULL,
    "position_profile_version_id" TEXT NOT NULL,
    "fit_json" JSONB NOT NULL,
    "report_json" JSONB,
    "status" TEXT NOT NULL DEFAULT 'computed',
    "error" TEXT,
    "llm_meta" JSONB,

    CONSTRAINT "position_fit_report_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "position_fit_report_folder_created_idx" ON "position_fit_report"("folder_key", "created_at");

-- CreateIndex
CREATE INDEX "position_fit_report_version_idx" ON "position_fit_report"("position_profile_version_id");

-- AddForeignKey
ALTER TABLE "position_fit_report" ADD CONSTRAINT "position_fit_report_position_profile_version_id_fkey" FOREIGN KEY ("position_profile_version_id") REFERENCES "position_profile_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;