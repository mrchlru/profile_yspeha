import { NextRequest, NextResponse } from "next/server";

import { requireFullAdminSession } from "@/lib/admin/requireAdminApi";
import {
  extractPositionProfileSourceText,
  normalizePastedPositionProfileText,
} from "@/lib/positionProfiles/extractPositionProfileSourceText";
import { generatePositionProfileDraftWithLlm } from "@/lib/positionProfiles/generatePositionProfileDraft";
import {
  createPositionProfileWithSource,
  listPositionProfiles,
} from "@/lib/positionProfiles/positionProfileRepository";
import { savePositionProfileDraftLlmResult } from "@/lib/positionProfiles/positionProfileRepository";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest
): Promise<NextResponse<{ items: Awaited<ReturnType<typeof listPositionProfiles>> } | { error: string }>> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const items = await listPositionProfiles();
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireFullAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const generateDraft = req.nextUrl.searchParams.get("generateDraft") === "1";
  let title = "";
  let sourceTextResult;

  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json({ error: "Некорректная форма" }, { status: 400 });
    }
    title = String(formData.get("title") ?? "").trim();
    const pasted = String(formData.get("sourceText") ?? "").trim();
    const file = formData.get("file");
    if (file instanceof File && file.size > 0) {
      const buffer = Buffer.from(await file.arrayBuffer());
      sourceTextResult = await extractPositionProfileSourceText({
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        data: buffer,
      });
      if (!sourceTextResult.ok) {
        return NextResponse.json({ error: sourceTextResult.error }, { status: 400 });
      }
      try {
        const payload = await _createProfile({
          title,
          sourceText: sourceTextResult.text,
          sourceFileName: sourceTextResult.fileName,
          sourceFileMime: sourceTextResult.mimeType,
          sourceFileData: buffer,
          generateDraft,
        });
        return NextResponse.json(payload, { status: 201 });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Не удалось создать должность";
        return NextResponse.json({ error: message }, { status: 400 });
      }
    }
    if (pasted.length > 0) {
      sourceTextResult = normalizePastedPositionProfileText(pasted);
    } else {
      return NextResponse.json({ error: "Загрузите файл или вставьте текст ДИ" }, { status: 400 });
    }
  } else {
    const body = (await req.json()) as { title?: string; sourceText?: string };
    title = String(body.title ?? "").trim();
    sourceTextResult = normalizePastedPositionProfileText(String(body.sourceText ?? ""));
  }

  if (!title) {
    return NextResponse.json({ error: "Укажите название должности" }, { status: 400 });
  }
  if (!sourceTextResult.ok) {
    return NextResponse.json({ error: sourceTextResult.error }, { status: 400 });
  }

  try {
    const payload = await _createProfile({
      title,
      sourceText: sourceTextResult.text,
      generateDraft,
    });
    return NextResponse.json(payload, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Не удалось создать должность";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

async function _createProfile(input: {
  title: string;
  sourceText: string;
  sourceFileName?: string;
  sourceFileMime?: string;
  sourceFileData?: Buffer;
  generateDraft: boolean;
}): Promise<{ detail: Awaited<ReturnType<typeof createPositionProfileWithSource>>; draftError?: string }> {
  const detail = await createPositionProfileWithSource({
      title: input.title,
      sourceText: input.sourceText,
      sourceFileName: input.sourceFileName ?? null,
      sourceFileMime: input.sourceFileMime ?? null,
      sourceFileData: input.sourceFileData ?? null,
    });
    if (!input.generateDraft) {
      return { detail };
    }
    const draft = await generatePositionProfileDraftWithLlm({
      profileId: detail.profileJson.id,
      title: input.title,
      version: detail.profileJson.version,
      sourceText: input.sourceText,
      sessionRef: detail.profile.id,
    });
    if (!draft.ok) {
      return { detail, draftError: draft.error };
    }
    const saved = await savePositionProfileDraftLlmResult({
      profileId: detail.profile.id,
      profileJson: draft.profile,
      llmMeta: draft.llmMeta,
    });
  return { detail: saved ?? detail };
}