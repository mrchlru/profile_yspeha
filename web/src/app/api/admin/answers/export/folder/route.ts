import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { runFolderAnswersJsonExport } from "@/lib/admin/runFolderAnswersJsonExport";
import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { screeningServerLog } from "@/lib/logging/screeningServerLog";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const querySchema = z.object({
  folderKey: z.string().min(1).max(300),
});

/**
 * Выгрузка JSON с сырыми ответами по одной папке (только главный администратор).
 */
export async function GET(
  req: NextRequest
): Promise<NextResponse<Buffer | { error: string }>> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = querySchema.safeParse({
    folderKey: req.nextUrl.searchParams.get("folderKey") ?? "",
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Укажите folderKey" }, { status: 400 });
  }

  const { folderKey } = parsed.data;

  try {
    const result = await runFolderAnswersJsonExport(folderKey);
    if (!result) {
      return NextResponse.json({ error: "Нет ответов для выгрузки" }, { status: 404 });
    }

    screeningServerLog("admin_answers_export_folder", "download_ok", {
      folderKey,
      bytes: result.buffer.length,
    });

    return new NextResponse(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(result.fileName)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    screeningServerLog("admin_answers_export_folder", "failed", {
      folderKey,
      message: message.slice(0, 400),
    });
    return NextResponse.json(
      { error: "Ошибка при формировании JSON выгрузки." },
      { status: 500 }
    );
  }
}

export function POST(): NextResponse<{ error: string }> {
  return NextResponse.json({ error: "Method Not Allowed" }, { status: 405 });
}