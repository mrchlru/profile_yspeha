import { NextRequest, NextResponse } from "next/server";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { exportPositionProfileWorkbook } from "@/lib/positionProfiles/excel/exportPositionProfileWorkbook";
import { getPositionProfileDetail } from "@/lib/positionProfiles/positionProfileRepository";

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

  try {
    const buffer = await exportPositionProfileWorkbook(detail.profileJson);
    const safeName = detail.profileJson.title.replace(/[^\p{L}\d _-]+/gu, "").trim() || "profile";
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="profile.xlsx"; filename*=UTF-8''${encodeURIComponent(`profile-${safeName}.xlsx`)}`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Ошибка выгрузки" },
      { status: 500 }
    );
  }
}