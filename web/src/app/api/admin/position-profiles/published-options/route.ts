import { NextRequest, NextResponse } from "next/server";

import { requireAdminPanelSession } from "@/lib/admin/requireAdminApi";
import { listPublishedPositionProfileOptions } from "@/lib/positionProfiles/positionProfileRepository";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest
): Promise<
  NextResponse<
    | { items: Awaited<ReturnType<typeof listPublishedPositionProfileOptions>> }
    | { error: string }
  >
> {
  const auth = await requireAdminPanelSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const items = await listPublishedPositionProfileOptions();
  return NextResponse.json({ items });
}