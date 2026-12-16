ALTER TABLE "screening_submission" ADD COLUMN IF NOT EXISTS "prof_sb_score" JSONB;
ALTER TABLE "prof_sb_education_submission" ADD COLUMN IF NOT EXISTS "prof_sb_score" JSONB;