import { NextRequest, NextResponse } from "next/server";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { loadPositionProfiles } from "@/lib/employeeAssessmentReport/positionProfiles/loadPositionProfiles";

export const dynamic = "force-dynamic";

/**
 * Каталог профилей должностей (пока пустой).
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const catalog = await loadPositionProfiles();
  return NextResponse.json({
    ready: catalog.profiles.length > 0,
    version: catalog.version,
    profiles: catalog.profiles.map((p) => ({
      id: p.id,
      version: p.version,
      title: p.title,
    })),
  });
}