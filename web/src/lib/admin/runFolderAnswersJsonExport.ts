import { collectFolderAnswerSessionIds } from "@/lib/admin/collectFolderAnswerSessionIds";
import {
  fetchRawAnswersRecords,
  type RawAnswersRecord,
} from "@/lib/admin/fetchRawAnswersRecords";
import type { AnswersExportSuccess } from "@/lib/admin/runAnswersExport";
import { REPORT_EXPORT_TEST_KINDS } from "@/lib/admin/reportExportKinds";
import { parseEmployeeFolderKey } from "@/lib/admin/employeeFolderKey";
import { formatMoscowDateTime } from "@/lib/datetime/moscowTime";
import { prisma } from "@/lib/prisma";

/**
 * Формирует один JSON-файл со всеми сырыми ответами по папке сотрудника.
 */
export async function runFolderAnswersJsonExport(
  folderKey: string
): Promise<AnswersExportSuccess | null> {
  const trimmedKey = folderKey.trim();
  if (!trimmedKey) {
    return null;
  }

  const sessionsByKind = await collectFolderAnswerSessionIds(trimmedKey);
  const records: RawAnswersRecord[] = [];

  for (const testKind of REPORT_EXPORT_TEST_KINDS) {
    const sessionIds = sessionsByKind[testKind];
    if (!sessionIds || sessionIds.length === 0) {
      continue;
    }
    const chunk = await fetchRawAnswersRecords(testKind, sessionIds);
    records.push(...chunk);
  }

  if (records.length === 0) {
    return null;
  }

  records.sort((a, b) => b.completedAtDate.getTime() - a.completedAtDate.getTime());

  const displayName = await _resolveFolderDisplayName(trimmedKey, records);
  const stamp = formatMoscowDateTime(new Date()).replace(/[:\s]/g, "-").slice(0, 16);
  const safeStem =
    displayName
      .trim()
      .replace(/\s+/g, "_")
      .replace(/[\\/:*?"<>|]/g, "")
      .slice(0, 80) || "otvety";

  const payload = {
    folderKey: trimmedKey,
    exportedAt: formatMoscowDateTime(new Date()),
    person: displayName,
    sessions: records.map((record) => ({
      meta: {
        sessionId: record.sessionId,
        testKind: record.testKind,
        lastName: record.lastName,
        firstName: record.firstName,
        completedAt: record.completedAt,
        folderKey: record.folderKey,
      },
      answers: record.answers,
    })),
  };

  return {
    fileName: `otvety_${safeStem}_${stamp}.json`,
    buffer: Buffer.from(JSON.stringify(payload, null, 2), "utf-8"),
    contentType: "application/json; charset=utf-8",
  };
}

async function _resolveFolderDisplayName(
  folderKey: string,
  records: ReadonlyArray<RawAnswersRecord>
): Promise<string> {
  const parsed = parseEmployeeFolderKey(folderKey);
  if (parsed?.kind === "candidate") {
    const row = await prisma.candidateFolderRecord.findUnique({
      where: { folderKey: parsed.folderKey },
      select: { lastName: true, firstName: true, middleName: true },
    });
    if (row) {
      return [row.lastName, row.firstName, row.middleName]
        .filter((part) => part && part.trim())
        .join(" ")
        .trim();
    }
  }

  const first = records[0];
  if (first) {
    return `${first.lastName} ${first.firstName}`.trim();
  }
  return folderKey;
}