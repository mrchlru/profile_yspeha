import { NextRequest, NextResponse } from "next/server";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import type { PositionProfileV2 } from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import {
  getPositionProfileDetail,
  updatePositionProfileDraft,
} from "@/lib/positionProfiles/positionProfileRepository";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ profileId: string }> };

export async function GET(
  req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { profileId } = await context.params;
  const detail = await getPositionProfileDetail(profileId);
  if (!detail) {
    return NextResponse.json({ error: "Должность не найдена" }, { status: 404 });
  }
  return NextResponse.json({ detail });
}

export async function PATCH(
  req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { profileId } = await context.params;
  const body = (await req.json()) as { profileJson?: PositionProfileV2 };
  if (!body.profileJson) {
    return NextResponse.json({ error: "profileJson обязателен" }, { status: 400 });
  }
  const detail = await updatePositionProfileDraft({
    profileId,
    profileJson: body.profileJson,
  });
  if (!detail) {
    return NextResponse.json({ error: "Черновик не найден или уже опубликован" }, { status: 404 });
  }
  return NextResponse.json({ detail });
}