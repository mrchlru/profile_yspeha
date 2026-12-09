import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  listOrphanSubmissionsWithoutReport,
  loadOrphanSubmissionAnswers,
  type OrphanSubmissionKind,
} from "@/lib/admin/listOrphanSubmissionsWithoutReport";
import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { screeningServerLog } from "@/lib/logging/screeningServerLog";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const kindSchema = z.enum([
  "audit",
  "specialist_screening",
  "burnout",
  "attestation",
  "prof_sb_education",
  "invite_used_empty",
]);

/**
 * Список «сиротских» прохождений без папки и без отчёта (только главный админ).
 * ?kind=&sessionId= — скачать answers JSON одной сессии.
 */
export async function GET(
  req: NextRequest
): Promise<NextResponse<{ items: unknown } | unknown | { error: string }>> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const kindRaw = req.nextUrl.searchParams.get("kind");
  const sessionId = req.nextUrl.searchParams.get("sessionId")?.trim() ?? "";

  if (kindRaw || sessionId) {
    const kindParsed = kindSchema.safeParse(kindRaw);
    if (!kindParsed.success || sessionId.length < 8) {
      return NextResponse.json(
        { error: "Укажите kind и sessionId для выгрузки answers" },
        { status: 400 }
      );
    }
    const payload = await loadOrphanSubmissionAnswers({
      kind: kindParsed.data as OrphanSubmissionKind,
      sessionId,
    });
    if (!payload) {
      return NextResponse.json({ error: "Сессия не найдена или уже в папке" }, { status: 404 });
    }
    screeningServerLog("admin_orphans", "answers_download", {
      kind: payload.kind,
      sessionRef: payload.sessionId.slice(0, 10),
    });
    const fileName = `orphan_${payload.kind}_${payload.sessionId.slice(0, 8)}.json`;
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      },
    });
  }

  try {
    const items = await listOrphanSubmissionsWithoutReport();
    screeningServerLog("admin_orphans", "list_ok", { count: items.length });
    return NextResponse.json({ items });
  } catch (err) {
    screeningServerLog("admin_orphans", "list_failed", {
      errorName: err instanceof Error ? err.name : "unknown",
    });
    return NextResponse.json({ error: "Не удалось загрузить список" }, { status: 500 });
  }
}
