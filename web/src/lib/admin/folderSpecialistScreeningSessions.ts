import {
  formatMoscowDateTime,
  parseMoscowDateTimeLabel,
} from "@/lib/datetime/moscowTime";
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
 * Ищет по candidateFolderKey, кодам приглашений и «сиротам» по ФИО
 * (старый sync не писал accessInviteCode — при нахождении допривязываем).
 */
export async function listFolderSpecialistScreeningSessions(
  folderKey: string
): Promise<FolderSpecialistScreeningSessionRef[]> {
  const sessionSelect = {
    sessionId: true,
    createdAt: true,
    lastName: true,
    firstName: true,
    specialistScreeningReport: true,
  } as const;

  const byFolder = await prisma.specialistScreeningSubmission.findMany({
    where: { candidateFolderKey: folderKey },
    orderBy: { createdAt: "desc" },
    select: sessionSelect,
  });

  const invites = await prisma.accessInvite.findMany({
    where: {
      candidateFolderKey: folderKey,
      testKind: "specialist_screening",
    },
    select: {
      code: true,
      candidateFirstName: true,
      candidateLastName: true,
    },
  });
  const codes = invites.map((row) => row.code).filter((code) => code.length > 0);

  const byInviteCode =
    codes.length > 0
      ? await prisma.specialistScreeningSubmission.findMany({
          where: {
            accessInviteCode: { in: codes },
            OR: [{ candidateFolderKey: null }, { candidateFolderKey: folderKey }],
          },
          orderBy: { createdAt: "desc" },
          select: sessionSelect,
        })
      : [];

  const orphanRows = await _recoverOrphanSpecialistSessions({
    folderKey,
    invites,
    alreadyFound: new Set([...byFolder, ...byInviteCode].map((row) => row.sessionId)),
  });

  const seen = new Set<string>();
  const merged = [];
  for (const row of [...byFolder, ...byInviteCode, ...orphanRows]) {
    if (seen.has(row.sessionId)) {
      continue;
    }
    seen.add(row.sessionId);
    merged.push(_mapSession(row));
  }
  return merged.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

async function _recoverOrphanSpecialistSessions(input: {
  folderKey: string;
  invites: ReadonlyArray<{
    code: string;
    candidateFirstName: string | null;
    candidateLastName: string | null;
  }>;
  alreadyFound: ReadonlySet<string>;
}): Promise<
  Array<{
    sessionId: string;
    createdAt: Date;
    lastName: string;
    firstName: string;
    specialistScreeningReport: unknown;
  }>
> {
  const recovered = [];
  for (const invite of input.invites) {
    const firstName = invite.candidateFirstName?.trim() ?? "";
    const lastName = invite.candidateLastName?.trim() ?? "";
    if (firstName.length === 0 || lastName.length === 0) {
      continue;
    }
    const orphan = await prisma.specialistScreeningSubmission.findFirst({
      where: {
        accessInviteCode: null,
        firstName: { equals: firstName, mode: "insensitive" },
        lastName: { equals: lastName, mode: "insensitive" },
      },
      orderBy: { createdAt: "desc" },
      select: {
        sessionId: true,
        createdAt: true,
        lastName: true,
        firstName: true,
        specialistScreeningReport: true,
        answers: true,
      },
    });
    if (orphan === null || input.alreadyFound.has(orphan.sessionId)) {
      continue;
    }
    if (
      orphan.answers === null ||
      typeof orphan.answers !== "object" ||
      Object.keys(orphan.answers as object).length === 0
    ) {
      continue;
    }
    await prisma.specialistScreeningSubmission.update({
      where: { sessionId: orphan.sessionId },
      data: {
        accessInviteCode: invite.code,
        candidateFolderKey: input.folderKey,
      },
    });
    recovered.push({
      sessionId: orphan.sessionId,
      createdAt: orphan.createdAt,
      lastName: orphan.lastName,
      firstName: orphan.firstName,
      specialistScreeningReport: orphan.specialistScreeningReport,
    });
  }
  return recovered;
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
  const { activityAt, dateLabel } = _resolveSpecialistSessionActivity({
    createdAt: row.createdAt,
    report,
  });

  return {
    sessionId: row.sessionId,
    label: `${row.lastName} ${row.firstName} — ${dateLabel}`,
    createdAt: activityAt.toISOString(),
    referralSuggested: interpretation?.referralSuggested === true,
    phq9Item9Positive: interpretation?.phq9Item9Positive === true,
  };
}

/**
 * Дата на карточке: заключение ИИ → расчёт отчёта → createdAt сессии.
 */
function _resolveSpecialistSessionActivity(input: {
  createdAt: Date;
  report: SpecialistScreeningReportJson | null;
}): { activityAt: Date; dateLabel: string } {
  const candidates = [
    input.report?.conclusionGeneratedAt,
    input.report?.computedAt,
  ];
  for (const raw of candidates) {
    if (typeof raw !== "string" || raw.trim().length === 0) {
      continue;
    }
    const fromLabel = parseMoscowDateTimeLabel(raw);
    if (fromLabel !== null) {
      return { activityAt: new Date(fromLabel), dateLabel: raw.trim() };
    }
    const fromIso = Date.parse(raw);
    if (!Number.isNaN(fromIso)) {
      return {
        activityAt: new Date(fromIso),
        dateLabel: formatMoscowDateTime(fromIso),
      };
    }
  }
  return {
    activityAt: input.createdAt,
    dateLabel: formatMoscowDateTime(input.createdAt),
  };
}
