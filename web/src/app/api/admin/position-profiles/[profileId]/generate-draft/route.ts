import { NextRequest, NextResponse } from "next/server";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { generatePositionProfileDraftWithLlm } from "@/lib/positionProfiles/generatePositionProfileDraft";
import {
  isPositionProfileBlankFile,
  mergeBlankProfileWithAiDraft,
} from "@/lib/positionProfiles/mergeBlankProfileWithAiDraft";
import {
  getPositionProfileDetail,
  savePositionProfileDraftLlmResult,
} from "@/lib/positionProfiles/positionProfileRepository";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ profileId: string }> };

export async function POST(
  req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { profileId } = await context.params;
  const existing = await getPositionProfileDetail(profileId);
  if (!existing) {
    return NextResponse.json({ error: "Должность не найдена" }, { status: 404 });
  }
  const draft = await generatePositionProfileDraftWithLlm({
    profileId: existing.profileJson.id,
    title: existing.profile.title,
    version: existing.profileJson.version,
    sourceText: existing.sourceText,
    sessionRef: profileId,
  });
  if (!draft.ok) {
    return NextResponse.json({ error: draft.error }, { status: 503 });
  }
  const saved = await savePositionProfileDraftLlmResult({
    profileId,
    profileJson: isPositionProfileBlankFile(existing.sourceFileName)
      ? mergeBlankProfileWithAiDraft(existing.profileJson, draft.profile)
      : draft.profile,
    llmMeta: draft.llmMeta,
  });
  return NextResponse.json({ detail: saved });
}