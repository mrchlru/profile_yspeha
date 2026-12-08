import { formatMoscowDateTime } from "@/lib/datetime/moscowTime";
import { buildSpecialistScreeningInterpretation } from "@/lib/specialistScreening/specialistScreeningInterpretation";
import type { SpecialistScreeningReportJson } from "@/lib/specialistScreening/specialistScreeningReportTypes";
import { prisma } from "@/lib/prisma";

export type FolderSpecialistScreeningSessionRef = {
  sessionId: string;
  label: string;
  createdAt: string;
  referralSuggested: boolean;
  phq9Item9Positive: boolean;
};

/**
 * Возвращает прохождения скрининга депрессивных синдромов в папке.
 * Ищет и по candidateFolderKey, и по кодам приглашений этой папки (если папка не проставилась в submit).
 */
export async function listFolderSpecialistScreeningSessions(
  folderKey: string
): Promise<FolderSpecialistScreeningSessionRef[]> {
  const byFolder = await prisma.specialistScreeningSubmission.findMany({
    where: { candidateFolderKey: folderKey },
    orderBy: { createdAt: "desc" },
    select: {
      sessionId: true,
      createdAt: true,
      lastName: true,
      firstName: true,
      specialistScreeningReport: true,
    },
  });

  const inviteCodes = await prisma.accessInvite.findMany({
    where: {
      candidateFolderKey: folderKey,
      testKind: "specialist_screening",
    },
    select: { code: true },
  });
  const codes = inviteCodes.map((row) => row.code).filter((code) => code.length > 0);

  const byInviteCode =
    codes.length > 0
      ? await prisma.specialistScreeningSubmission.findMany({
          where: {
            accessInviteCode: { in: codes },
            OR: [{ candidateFolderKey: null }, { candidateFolderKey: folderKey }],
          },
          orderBy: { createdAt: "desc" },
          select: {
            sessionId: true,
            createdAt: true,
            lastName: true,
            firstName: true,
            specialistScreeningReport: true,
          },
        })
      : [];

  const seen = new Set<string>();
  const merged = [];
  for (const row of [...byFolder, ...byInviteCode]) {
    if (seen.has(row.sessionId)) {
      continue;
    }
    seen.add(row.sessionId);
    merged.push(_mapSession(row));
  }
  return merged.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function _mapSession(row: {
  sessionId: string;
  createdAt: Date;
  lastName: string;
  firstName: string;
  specialistScreeningReport: unknown;
}): FolderSpecialistScreeningSessionRef {
  const report = row.specialistScreeningReport as SpecialistScreeningReportJson | null;
  const interpretation =
    report?.interpretation ??
    (report?.scores ? buildSpecialistScreeningInterpretation(report.scores) : null);

  return {
    sessionId: row.sessionId,
    label: `${row.lastName} ${row.firstName} — ${formatMoscowDateTime(row.createdAt)}`,
    createdAt: row.createdAt.toISOString(),
    referralSuggested: interpretation?.referralSuggested === true,
    phq9Item9Positive: interpretation?.phq9Item9Positive === true,
  };
}
