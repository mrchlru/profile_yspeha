import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { listChangeableInviteTestKinds } from "@/lib/admin/adminTestCatalog";
import { requireAdminPanelSession, requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { isTestKind } from "@/lib/access/testKinds";
import { createAccessInvitesWithPosition } from "@/lib/positionProfiles/createAccessInvitesWithPosition";
import { screeningServerLog } from "@/lib/logging/screeningServerLog";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  testKind: z.string().min(1),
  positionProfileId: z.string().trim().min(1).max(40).optional(),
  candidates: z
    .array(
      z.object({
        lastName: z.string().trim().min(1).max(80).optional(),
        firstName: z.string().trim().min(1).max(80).optional(),
        middleName: z.string().trim().max(80).optional(),
        folderKey: z.string().trim().min(1).max(200).optional(),
        positionLevel: z.string().trim().max(40).optional(),
      })
    )
    .min(1)
    .max(50),
  devMode: z.boolean().optional(),
  avProctorDisabled: z.boolean().optional(),
});

/**
 * Массовое создание приглашений с общей должностью (ТЗ этап 3).
 */
export async function POST(
  req: NextRequest
): Promise<
  NextResponse<
    | {
        ok: true;
        count: number;
        codes: ReadonlyArray<string>;
        positionProfileVersionId: string | null;
      }
    | { error: string }
  >
> {
  const auth = await requireAdminPanelSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let jsonBody: unknown;
  try {
    jsonBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(jsonBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректные данные" }, { status: 400 });
  }

  if (!isTestKind(parsed.data.testKind)) {
    return NextResponse.json({ error: "Неизвестный тип теста" }, { status: 400 });
  }
  if (!listChangeableInviteTestKinds().includes(parsed.data.testKind)) {
    return NextResponse.json(
      { error: "Этот тип тестирования недоступен для новых приглашений" },
      { status: 400 }
    );
  }

  if (parsed.data.devMode === true) {
    const fullAdmin = await requireFullAdminSession(req);
    if (!fullAdmin.ok) {
      return NextResponse.json(
        { error: "DEV-режим доступен только главному администратору" },
        { status: 403 }
      );
    }
  }

  const result = await createAccessInvitesWithPosition({
    testKind: parsed.data.testKind,
    positionProfileId: parsed.data.positionProfileId,
    candidates: parsed.data.candidates,
    devMode: parsed.data.devMode,
    avProctorDisabled: parsed.data.avProctorDisabled,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  screeningServerLog("admin_access_invite_bulk", "created", {
    count: result.invites.length,
    testKind: parsed.data.testKind,
    hasPosition: Boolean(parsed.data.positionProfileId),
  });

  return NextResponse.json({
    ok: true,
    count: result.invites.length,
    codes: result.invites.map((row) => row.code),
    positionProfileVersionId: result.positionProfileVersionId,
  });
}
