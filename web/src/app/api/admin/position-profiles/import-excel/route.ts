import { NextRequest, NextResponse } from "next/server";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { parsePositionProfileWorkbook } from "@/lib/positionProfiles/excel/parsePositionProfileWorkbook";
import { createPositionProfileWithSource } from "@/lib/positionProfiles/positionProfileRepository";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Ожидается multipart/form-data" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Файл не передан" }, { status: 400 });
  }
  const overrideTitle = String(formData.get("title") ?? "").trim();

  const buffer = Buffer.from(await file.arrayBuffer());
  const parsed = parsePositionProfileWorkbook({
    data: buffer,
    fileName: file.name,
  });
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const title = overrideTitle || parsed.title;
  const profileJson = { ...parsed.profile, title, id: parsed.profile.id };

  try {
    const detail = await createPositionProfileWithSource({
      title,
      sourceText: parsed.sourceText,
      sourceFileName: file.name,
      sourceFileMime: file.type || "application/vnd.ms-excel",
      sourceFileData: buffer,
      profileJson,
    });
    return NextResponse.json({ detail, warnings: parsed.warnings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Не удалось сохранить" },
      { status: 400 }
    );
  }
}