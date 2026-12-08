-- Привязка прохождения аудита к коду приглашения (изоляция сессий между попытками).
ALTER TABLE "audit_submission" ADD COLUMN "access_invite_code" TEXT;

CREATE INDEX "audit_submission_access_invite_code_idx" ON "audit_submission"("access_invite_code");
