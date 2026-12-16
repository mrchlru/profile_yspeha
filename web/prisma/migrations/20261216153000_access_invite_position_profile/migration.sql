-- AlterTable
ALTER TABLE "access_invite" ADD COLUMN "position_profile_id" TEXT;
ALTER TABLE "access_invite" ADD COLUMN "position_profile_version_id" TEXT;

-- CreateIndex
CREATE INDEX "access_invite_position_profile_id_idx" ON "access_invite"("position_profile_id");

-- AddForeignKey
ALTER TABLE "access_invite" ADD CONSTRAINT "access_invite_position_profile_id_fkey" FOREIGN KEY ("position_profile_id") REFERENCES "position_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "access_invite" ADD CONSTRAINT "access_invite_position_profile_version_id_fkey" FOREIGN KEY ("position_profile_version_id") REFERENCES "position_profile_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;