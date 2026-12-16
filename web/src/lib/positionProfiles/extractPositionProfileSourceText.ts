const MAX_BYTES = 10 * 1024 * 1024;
const MAX_CHARS = 40_000;
const MIN_TEXT_CHARS = 200;

export type ExtractPositionProfileTextResult =
  | { ok: true; text: string; mimeType: string; fileName: string }
  | { ok: false; error: string };

/**
 * Извлекает текст из ДИ (.docx / .doc / .pdf / .txt), обрезает до 40 000 символов.
 */
export async function extractPositionProfileSourceText(input: {
  fileName: string;
  mimeType: string;
  data: Buffer;
}): Promise<ExtractPositionProfileTextResult> {
  if (input.data.byteLength > MAX_BYTES) {
    return { ok: false, error: "Файл больше 10 МБ" };
  }
  const ext = _extension(input.fileName);
  let text = "";
  try {
    if (ext === "txt" || input.mimeType.includes("text/plain")) {
      text = input.data.toString("utf8");
    } else if (ext === "docx" || input.mimeType.includes("wordprocessingml")) {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer: input.data });
      text = result.value;
    } else if (ext === "doc" || input.mimeType.includes("msword")) {
      const WordExtractor = (await import("word-extractor")).default;
      const extractor = new WordExtractor();
      const doc = await extractor.extract(input.data);
      text = doc.getBody();
    } else if (ext === "pdf" || input.mimeType.includes("pdf")) {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: input.data });
      try {
        const parsed = await parser.getText();
        text = parsed.text;
      } finally {
        await parser.destroy();
      }
    } else {
      return { ok: false, error: "Поддерживаются форматы .doc, .docx, .pdf и .txt" };
    }
  } catch {
    return { ok: false, error: "Не удалось прочитать файл" };
  }

  const trimmed = text.replace(/\r\n/g, "\n").trim();
  if (trimmed.length < MIN_TEXT_CHARS) {
    return {
      ok: false,
      error: "В файле нет текста, загрузите .docx или вставьте текст",
    };
  }
  return {
    ok: true,
    text: trimmed.slice(0, MAX_CHARS),
    mimeType: input.mimeType,
    fileName: input.fileName,
  };
}

export function normalizePastedPositionProfileText(text: string): ExtractPositionProfileTextResult {
  const trimmed = text.replace(/\r\n/g, "\n").trim();
  if (trimmed.length < MIN_TEXT_CHARS) {
    return {
      ok: false,
      error: "Текст слишком короткий (нужно не менее 200 символов)",
    };
  }
  return {
    ok: true,
    text: trimmed.slice(0, MAX_CHARS),
    mimeType: "text/plain",
    fileName: "manual-paste.txt",
  };
}

function _extension(fileName: string): string {
  const parts = fileName.toLowerCase().split(".");
  return parts.length > 1 ? (parts.pop() ?? "") : "";
}