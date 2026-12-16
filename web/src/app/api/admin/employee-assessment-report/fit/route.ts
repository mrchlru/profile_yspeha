import { NextRequest, NextResponse } from "next/server";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { buildFolderAssessmentAnalysis } from "@/lib/employeeAssessmentReport/buildFolderAssessmentAnalysis";
import { computePositionFitScore } from "@/lib/employeeAssessmentReport/fit/computePositionFitScore";
import { prepareEmployeeAssessmentFitB } from "@/lib/employeeAssessmentReport/fit/generateEmployeeAssessmentFitB";
import { findPositionProfile, loadPositionProfiles } from "@/lib/employeeAssessmentReport/positionProfiles/loadPositionProfiles";

export const dynamic = "force-dynamic";

/**
 * Детерминированный fit по профилю должности (без LLM B).
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const folderKey = req.nextUrl.searchParams.get("folderKey")?.trim() ?? "";
  const profileId = req.nextUrl.searchParams.get("profileId")?.trim() ?? "";

  if (!folderKey) {
    return NextResponse.json({ error: "folderKey обязателен" }, { status: 400 });
  }

  const catalog = await loadPositionProfiles();
  if (catalog.profiles.length === 0) {
    return NextResponse.json({
      available: false,
      reason: "position_profiles_not_configured",
      message: "Профили должностей ещё не загружены. Fit будет доступен позже.",
    });
  }

  if (!profileId) {
    return NextResponse.json({ error: "profileId обязателен" }, { status: 400 });
  }

  const profile = await findPositionProfile(profileId);
  if (!profile) {
    return NextResponse.json({ error: "Профиль не найден" }, { status: 404 });
  }

  const analysis = await buildFolderAssessmentAnalysis(folderKey);
  if (!analysis) {
    return NextResponse.json({ error: "Нет сессий для папки" }, { status: 404 });
  }

  const fit_score = computePositionFitScore({
    profile,
    scorecards: analysis.current,
    rule_flags: analysis.rule_flags,
  });

  const fit_b = prepareEmployeeAssessmentFitB({ profile, fit_score });

  return NextResponse.json({
    available: true,
    fit_score,
    fit_b,
    analysisMeta: {
      ruleRulesVersion: analysis.riskRulesVersion,
      missing_methods: analysis.missing_methods,
    },
  });
}