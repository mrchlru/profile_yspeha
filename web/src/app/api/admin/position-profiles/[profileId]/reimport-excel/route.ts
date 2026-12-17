import { NextRequest, NextResponse } from "next/server";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import { parsePositionProfileWorkbook } from "@/lib/positionProfiles/excel/parsePositionProfileWorkbook";
import { isPositionProfileBlankFile } from "@/lib/positionProfiles/mergeBlankProfileWithAiDraft";
import {
  getPositionProfileDraftSourceFile,
  replacePositionProfileDraftFromBlank,
} from "@/lib/positionProfiles/positionProfileRepository";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ profileId: string }> };

/** Заново читает сохранённый бланк черновика: правки в форме заменяются данными файла. */
export async function POST(req: NextRequest, context: RouteContext): Promise<NextResponse> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { profileId } = await context.params;
  const source = await getPositionProfileDraftSourceFile(profileId);
  if (!source || !isPositionProfileBlankFile(source.fileName)) {
    return NextResponse.json(
      { error: "Перечитать можно только черновик, созданный из бланка Excel" },
      { status: 400 }
    );
  }
  const parsed = parsePositionProfileWorkbook({ data: source.data, fileName: source.fileName });
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const detail = await replacePositionProfileDraftFromBlank({
    profileId,
    sourceText: parsed.sourceText,
    profileJson: {
      ...parsed.profile,
      id: source.profileJson.id,
      version: source.profileJson.version,
      title: source.title,
    },
  });
  if (!detail) {
    return NextResponse.json({ error: "Черновик не найден или уже опубликован" }, { status: 404 });
  }
  return NextResponse.json({ detail, warnings: parsed.warnings });
}
