import { Prisma } from "@/generated/prisma/client";

import { ADMIN_EMPLOYEE_ASSESSMENT_LABEL, TEST_KIND_LABELS } from "@/lib/access/testKinds";
import { prisma } from "@/lib/prisma";

export type OrphanSubmissionKind =
  | "audit"
  | "specialist_screening"
  | "burnout"
  | "attestation"
  | "prof_sb_education";

export type OrphanSubmissionRow = {
  kind: OrphanSubmissionKind;
  kindLabel: string;
  sessionId: string;
  personName: string;
  createdAt: string;
  accessInviteCode: string | null;
  answerKeyCount: number;
  hasReport: boolean;
};

const LIMIT_PER_KIND = 200;

/**
 * Прохождения без папки и без отчёта — «потерянные» ответы для главного админа.
 */
export async function listOrphanSubmissionsWithoutReport(): Promise<
  ReadonlyArray<OrphanSubmissionRow>
> {
  const [audit, specialist, burnout, attestation, prof] = await Promise.all([
    _listAuditOrphans(),
    _listSpecialistOrphans(),
    _listBurnoutOrphans(),
    _listAttestationOrphans(),
    _listProfOrphans(),
  ]);

  return [...audit, ...specialist, ...burnout, ...attestation, ...prof].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );
}

/**
 * Сырые answers одной «сиротской» сессии (только без папки).
 */
export async function loadOrphanSubmissionAnswers(input: {
  kind: OrphanSubmissionKind;
  sessionId: string;
}): Promise<{
  kind: OrphanSubmissionKind;
  sessionId: string;
  personName: string;
  accessInviteCode: string | null;
  candidateFolderKey: string | null;
  createdAt: string;
  answers: unknown;
} | null> {
  if (input.kind === "audit") {
    const row = await prisma.auditSubmission.findUnique({
      where: { sessionId: input.sessionId },
      select: {
        sessionId: true,
        firstName: true,
        lastName: true,
        accessInviteCode: true,
        candidateFolderKey: true,
        createdAt: true,
        answers: true,
      },
    });
    if (!row || row.candidateFolderKey !== null) {
      return null;
    }
    return {
      kind: "audit",
      sessionId: row.sessionId,
      personName: `${row.lastName} ${row.firstName}`.trim(),
      accessInviteCode: row.accessInviteCode,
      candidateFolderKey: row.candidateFolderKey,
      createdAt: row.createdAt.toISOString(),
      answers: row.answers,
    };
  }

  if (input.kind === "specialist_screening") {
    const row = await prisma.specialistScreeningSubmission.findUnique({
      where: { sessionId: input.sessionId },
      select: {
        sessionId: true,
        firstName: true,
        lastName: true,
        accessInviteCode: true,
        candidateFolderKey: true,
        createdAt: true,
        answers: true,
      },
    });
    if (!row || row.candidateFolderKey !== null) {
      return null;
    }
    return {
      kind: "specialist_screening",
      sessionId: row.sessionId,
      personName: `${row.lastName} ${row.firstName}`.trim(),
      accessInviteCode: row.accessInviteCode,
      candidateFolderKey: row.candidateFolderKey,
      createdAt: row.createdAt.toISOString(),
      answers: row.answers,
    };
  }

  if (input.kind === "burnout") {
    const row = await prisma.burnoutSubmission.findUnique({
      where: { sessionId: input.sessionId },
      select: {
        sessionId: true,
        firstName: true,
        lastName: true,
        accessInviteCode: true,
        candidateFolderKey: true,
        createdAt: true,
        answers: true,
      },
    });
    if (!row || row.candidateFolderKey !== null) {
      return null;
    }
    return {
      kind: "burnout",
      sessionId: row.sessionId,
      personName: `${row.lastName} ${row.firstName}`.trim(),
      accessInviteCode: row.accessInviteCode,
      candidateFolderKey: row.candidateFolderKey,
      createdAt: row.createdAt.toISOString(),
      answers: row.answers,
    };
  }

  if (input.kind === "attestation") {
    const row = await prisma.attestationSubmission.findUnique({
      where: { sessionId: input.sessionId },
      select: {
        sessionId: true,
        firstName: true,
        lastName: true,
        accessInviteCode: true,
        candidateFolderKey: true,
        createdAt: true,
        answers: true,
      },
    });
    if (!row || row.candidateFolderKey !== null) {
      return null;
    }
    return {
      kind: "attestation",
      sessionId: row.sessionId,
      personName: `${row.lastName} ${row.firstName}`.trim(),
      accessInviteCode: row.accessInviteCode,
      candidateFolderKey: row.candidateFolderKey,
      createdAt: row.createdAt.toISOString(),
      answers: row.answers,
    };
  }

  const row = await prisma.profSbEducationSubmission.findUnique({
    where: { sessionId: input.sessionId },
    select: {
      sessionId: true,
      firstName: true,
      lastName: true,
      accessInviteCode: true,
      candidateFolderKey: true,
      createdAt: true,
      answers: true,
    },
  });
  if (!row || row.candidateFolderKey !== null) {
    return null;
  }
  return {
    kind: "prof_sb_education",
    sessionId: row.sessionId,
    personName: `${row.lastName} ${row.firstName}`.trim(),
    accessInviteCode: row.accessInviteCode,
    candidateFolderKey: row.candidateFolderKey,
    createdAt: row.createdAt.toISOString(),
    answers: row.answers,
  };
}

async function _listAuditOrphans(): Promise<OrphanSubmissionRow[]> {
  const rows = await prisma.auditSubmission.findMany({
    where: {
      candidateFolderKey: null,
      auditReport: { equals: Prisma.DbNull },
    },
    orderBy: { createdAt: "desc" },
    take: LIMIT_PER_KIND,
    select: {
      sessionId: true,
      createdAt: true,
      firstName: true,
      lastName: true,
      accessInviteCode: true,
      answers: true,
      auditReport: true,
    },
  });
  return rows
    .map((row) =>
      _toRow({
        kind: "audit",
        kindLabel: ADMIN_EMPLOYEE_ASSESSMENT_LABEL,
        sessionId: row.sessionId,
        createdAt: row.createdAt,
        firstName: row.firstName,
        lastName: row.lastName,
        accessInviteCode: row.accessInviteCode,
        answers: row.answers,
        hasReport: row.auditReport !== null && row.auditReport !== undefined,
      })
    )
    .filter((row) => row.answerKeyCount > 0);
}

async function _listSpecialistOrphans(): Promise<OrphanSubmissionRow[]> {
  const rows = await prisma.specialistScreeningSubmission.findMany({
    where: {
      candidateFolderKey: null,
      specialistScreeningReport: { equals: Prisma.DbNull },
    },
    orderBy: { createdAt: "desc" },
    take: LIMIT_PER_KIND,
    select: {
      sessionId: true,
      createdAt: true,
      firstName: true,
      lastName: true,
      accessInviteCode: true,
      answers: true,
      specialistScreeningReport: true,
    },
  });
  return rows
    .map((row) =>
      _toRow({
        kind: "specialist_screening",
        kindLabel: TEST_KIND_LABELS.specialist_screening,
        sessionId: row.sessionId,
        createdAt: row.createdAt,
        firstName: row.firstName,
        lastName: row.lastName,
        accessInviteCode: row.accessInviteCode,
        answers: row.answers,
        hasReport: row.specialistScreeningReport !== null,
      })
    )
    .filter((row) => row.answerKeyCount > 0);
}

async function _listBurnoutOrphans(): Promise<OrphanSubmissionRow[]> {
  const rows = await prisma.burnoutSubmission.findMany({
    where: {
      candidateFolderKey: null,
      burnoutReport: { equals: Prisma.DbNull },
    },
    orderBy: { createdAt: "desc" },
    take: LIMIT_PER_KIND,
    select: {
      sessionId: true,
      createdAt: true,
      firstName: true,
      lastName: true,
      accessInviteCode: true,
      answers: true,
      burnoutReport: true,
    },
  });
  return rows
    .map((row) =>
      _toRow({
        kind: "burnout",
        kindLabel: TEST_KIND_LABELS.burnout,
        sessionId: row.sessionId,
        createdAt: row.createdAt,
        firstName: row.firstName,
        lastName: row.lastName,
        accessInviteCode: row.accessInviteCode,
        answers: row.answers,
        hasReport: row.burnoutReport !== null,
      })
    )
    .filter((row) => row.answerKeyCount > 0);
}

async function _listAttestationOrphans(): Promise<OrphanSubmissionRow[]> {
  const rows = await prisma.attestationSubmission.findMany({
    where: {
      candidateFolderKey: null,
      attestationReport: { equals: Prisma.DbNull },
    },
    orderBy: { createdAt: "desc" },
    take: LIMIT_PER_KIND,
    select: {
      sessionId: true,
      createdAt: true,
      firstName: true,
      lastName: true,
      accessInviteCode: true,
      answers: true,
      attestationReport: true,
    },
  });
  return rows
    .map((row) =>
      _toRow({
        kind: "attestation",
        kindLabel: TEST_KIND_LABELS.attestation,
        sessionId: row.sessionId,
        createdAt: row.createdAt,
        firstName: row.firstName,
        lastName: row.lastName,
        accessInviteCode: row.accessInviteCode,
        answers: row.answers,
        hasReport: row.attestationReport !== null,
      })
    )
    .filter((row) => row.answerKeyCount > 0);
}

async function _listProfOrphans(): Promise<OrphanSubmissionRow[]> {
  const rows = await prisma.profSbEducationSubmission.findMany({
    where: {
      candidateFolderKey: null,
      profReport: { equals: Prisma.DbNull },
    },
    orderBy: { createdAt: "desc" },
    take: LIMIT_PER_KIND,
    select: {
      sessionId: true,
      createdAt: true,
      firstName: true,
      lastName: true,
      accessInviteCode: true,
      answers: true,
      profReport: true,
    },
  });
  return rows
    .map((row) =>
      _toRow({
        kind: "prof_sb_education",
        kindLabel: TEST_KIND_LABELS.prof_sb_education,
        sessionId: row.sessionId,
        createdAt: row.createdAt,
        firstName: row.firstName,
        lastName: row.lastName,
        accessInviteCode: row.accessInviteCode,
        answers: row.answers,
        hasReport: row.profReport !== null,
      })
    )
    .filter((row) => row.answerKeyCount > 0);
}

function _toRow(input: {
  kind: OrphanSubmissionKind;
  kindLabel: string;
  sessionId: string;
  createdAt: Date;
  firstName: string;
  lastName: string;
  accessInviteCode: string | null;
  answers: unknown;
  hasReport: boolean;
}): OrphanSubmissionRow {
  return {
    kind: input.kind,
    kindLabel: input.kindLabel,
    sessionId: input.sessionId,
    personName: `${input.lastName} ${input.firstName}`.trim(),
    createdAt: input.createdAt.toISOString(),
    accessInviteCode: input.accessInviteCode,
    answerKeyCount: _jsonKeyCount(input.answers),
    hasReport: input.hasReport,
  };
}

function _jsonKeyCount(value: unknown): number {
  if (value === null || typeof value !== "object") {
    return 0;
  }
  return Object.keys(value as object).length;
}
