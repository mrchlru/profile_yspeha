-- CreateTable
CREATE TABLE "position_profile" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "archived_at" TIMESTAMP(3),
    "current_version_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "position_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "position_profile_version" (
    "id" TEXT NOT NULL,
    "profile_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "source_file_name" TEXT,
    "source_file_mime" TEXT,
    "source_file_data" BYTEA,
    "source_text" TEXT NOT NULL,
    "profile_json" JSONB NOT NULL,
    "llm_meta" JSONB,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "position_profile_version_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "position_profile_slug_key" ON "position_profile"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "position_profile_current_version_id_key" ON "position_profile"("current_version_id");

-- CreateIndex
CREATE INDEX "position_profile_title_idx" ON "position_profile"("title");

-- CreateIndex
CREATE INDEX "position_profile_version_status_idx" ON "position_profile_version"("profile_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "position_profile_version_num_uq" ON "position_profile_version"("profile_id", "version");

-- AddForeignKey
ALTER TABLE "position_profile" ADD CONSTRAINT "position_profile_current_version_id_fkey" FOREIGN KEY ("current_version_id") REFERENCES "position_profile_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_profile_version" ADD CONSTRAINT "position_profile_version_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "position_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;