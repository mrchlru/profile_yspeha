import { NextRequest, NextResponse } from "next/server";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { publishPositionProfile } from "@/lib/positionProfiles/positionProfileRepository";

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
  const result = await publishPositionProfile(profileId);
  if (!result.ok) {
    return NextResponse.json({ error: "Проверка не пройдена", issues: result.issues }, { status: 400 });
  }
  return NextResponse.json({ detail: result.detail });
}