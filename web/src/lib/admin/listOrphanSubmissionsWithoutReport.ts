import { Prisma } from "@/generated/prisma/client";

import {
  ADMIN_EMPLOYEE_ASSESSMENT_LABEL,
  isAttestationTestKind,
  isAuditAccessTestKind,
  isBurnoutTestKind,
  isProfSbEducationTestKind,
  isSpecialistScreeningTestKind,
  TEST_KIND_LABELS,
  type TestKind,
} from "@/lib/access/testKinds";
import { prisma } from "@/lib/prisma";

export type OrphanSubmissionKind =
  | "audit"
  | "specialist_screening"
  | "burnout"
  | "attestation"
  | "prof_sb_education"
  | "invite_used_empty";

export type OrphanSubmissionRow = {
  kind: OrphanSubmissionKind;
  kindLabel: string;
  sessionId: string;
  personName: string;
  createdAt: string;
  accessInviteCode: string | null;
  candidateFolderKey: string | null;
  answerKeyCount: number;
  hasReport: boolean;
  /** Нет папки сотрудника. */
  unbound: boolean;
};

const LIMIT_PER_KIND = 500;

/**
 * Потерянные данные для главного админа:
 * 1) прохождения с ответами без готового отчёта (с папкой или без);
 * 2) приглашения «Пройден» без submission с ответами.
 */
export async function listOrphanSubmissionsWithoutReport(): Promise<
  ReadonlyArray<OrphanSubmissionRow>
> {
  const [audit, specialist, burnout, attestation, prof, emptyInvites] = await Promise.all([
    _listAuditWithoutReport(),
    _listSpecialistWithoutReport(),
    _listBurnoutWithoutReport(),
    _listAttestationWithoutReport(),
    _listProfWithoutReport(),
    _listUsedInvitesWithoutAnswers(),
  ]);

  return [...audit, ...specialist, ...burnout, ...attestation, ...prof, ...emptyInvites].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );
}

/**
 * Сырые answers сессии без готового отчёта.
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
  if (input.kind === "invite_used_empty") {
    return null;
  }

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
        auditReport: true,
      },
    });
    if (!row || _hasJsonReport(row.auditReport)) {
      return null;
    }
    return _answersPayload("audit", row);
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
        specialistScreeningReport: true,
      },
    });
    if (!row || _hasJsonReport(row.specialistScreeningReport)) {
      return null;
    }
    return _answersPayload("specialist_screening", row);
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
        burnoutReport: true,
      },
    });
    if (!row || _hasJsonReport(row.burnoutReport)) {
      return null;
    }
    return _answersPayload("burnout", row);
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
        attestationReport: true,
      },
    });
    if (!row || _hasJsonReport(row.attestationReport)) {
      return null;
    }
    return _answersPayload("attestation", row);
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
      profReport: true,
    },
  });
  if (!row || _hasJsonReport(row.profReport)) {
    return null;
  }
  return _answersPayload("prof_sb_education", row);
}

function _answersPayload(
  kind: Exclude<OrphanSubmissionKind, "invite_used_empty">,
  row: {
    sessionId: string;
    firstName: string;
    lastName: string;
    accessInviteCode: string | null;
    candidateFolderKey: string | null;
    createdAt: Date;
    answers: unknown;
  }
): {
  kind: OrphanSubmissionKind;
  sessionId: string;
  personName: string;
  accessInviteCode: string | null;
  candidateFolderKey: string | null;
  createdAt: string;
  answers: unknown;
} {
  return {
    kind,
    sessionId: row.sessionId,
    personName: `${row.lastName} ${row.firstName}`.trim(),
    accessInviteCode: row.accessInviteCode,
    candidateFolderKey: row.candidateFolderKey,
    createdAt: row.createdAt.toISOString(),
    answers: row.answers,
  };
}

async function _listAuditWithoutReport(): Promise<OrphanSubmissionRow[]> {
  const rows = await prisma.auditSubmission.findMany({
    where: {
      OR: [{ auditReport: { equals: Prisma.DbNull } }, { candidateFolderKey: null }],
    },
    orderBy: { createdAt: "desc" },
    take: LIMIT_PER_KIND,
    select: {
      sessionId: true,
      createdAt: true,
      firstName: true,
      lastName: true,
      accessInviteCode: true,
      candidateFolderKey: true,
      answers: true,
      auditReport: true,
    },
  });
  return rows
    .filter((row) => _jsonKeyCount(row.answers) > 0 && !_hasJsonReport(row.auditReport))
    .map((row) =>
      _toRow({
        kind: "audit",
        kindLabel: ADMIN_EMPLOYEE_ASSESSMENT_LABEL,
        sessionId: row.sessionId,
        createdAt: row.createdAt,
        firstName: row.firstName,
        lastName: row.lastName,
        accessInviteCode: row.accessInviteCode,
        candidateFolderKey: row.candidateFolderKey,
        answers: row.answers,
      })
    );
}

async function _listSpecialistWithoutReport(): Promise<OrphanSubmissionRow[]> {
  const rows = await prisma.specialistScreeningSubmission.findMany({
    where: {
      OR: [
        { specialistScreeningReport: { equals: Prisma.DbNull } },
        { candidateFolderKey: null },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: LIMIT_PER_KIND,
    select: {
      sessionId: true,
      createdAt: true,
      firstName: true,
      lastName: true,
      accessInviteCode: true,
      candidateFolderKey: true,
      answers: true,
      specialistScreeningReport: true,
    },
  });
  return rows
    .filter(
      (row) => _jsonKeyCount(row.answers) > 0 && !_hasJsonReport(row.specialistScreeningReport)
    )
    .map((row) =>
      _toRow({
        kind: "specialist_screening",
        kindLabel: TEST_KIND_LABELS.specialist_screening,
        sessionId: row.sessionId,
        createdAt: row.createdAt,
        firstName: row.firstName,
        lastName: row.lastName,
        accessInviteCode: row.accessInviteCode,
        candidateFolderKey: row.candidateFolderKey,
        answers: row.answers,
      })
    );
}

async function _listBurnoutWithoutReport(): Promise<OrphanSubmissionRow[]> {
  const rows = await prisma.burnoutSubmission.findMany({
    where: {
      OR: [{ burnoutReport: { equals: Prisma.DbNull } }, { candidateFolderKey: null }],
    },
    orderBy: { createdAt: "desc" },
    take: LIMIT_PER_KIND,
    select: {
      sessionId: true,
      createdAt: true,
      firstName: true,
      lastName: true,
      accessInviteCode: true,
      candidateFolderKey: true,
      answers: true,
      burnoutReport: true,
    },
  });
  return rows
    .filter((row) => _jsonKeyCount(row.answers) > 0 && !_hasJsonReport(row.burnoutReport))
    .map((row) =>
      _toRow({
        kind: "burnout",
        kindLabel: TEST_KIND_LABELS.burnout,
        sessionId: row.sessionId,
        createdAt: row.createdAt,
        firstName: row.firstName,
        lastName: row.lastName,
        accessInviteCode: row.accessInviteCode,
        candidateFolderKey: row.candidateFolderKey,
        answers: row.answers,
      })
    );
}

async function _listAttestationWithoutReport(): Promise<OrphanSubmissionRow[]> {
  const rows = await prisma.attestationSubmission.findMany({
    where: {
      OR: [{ attestationReport: { equals: Prisma.DbNull } }, { candidateFolderKey: null }],
    },
    orderBy: { createdAt: "desc" },
    take: LIMIT_PER_KIND,
    select: {
      sessionId: true,
      createdAt: true,
      firstName: true,
      lastName: true,
      accessInviteCode: true,
      candidateFolderKey: true,
      answers: true,
      attestationReport: true,
    },
  });
  return rows
    .filter((row) => _jsonKeyCount(row.answers) > 0 && !_hasJsonReport(row.attestationReport))
    .map((row) =>
      _toRow({
        kind: "attestation",
        kindLabel: TEST_KIND_LABELS.attestation,
        sessionId: row.sessionId,
        createdAt: row.createdAt,
        firstName: row.firstName,
        lastName: row.lastName,
        accessInviteCode: row.accessInviteCode,
        candidateFolderKey: row.candidateFolderKey,
        answers: row.answers,
      })
    );
}

async function _listProfWithoutReport(): Promise<OrphanSubmissionRow[]> {
  const rows = await prisma.profSbEducationSubmission.findMany({
    where: {
      OR: [{ profReport: { equals: Prisma.DbNull } }, { candidateFolderKey: null }],
    },
    orderBy: { createdAt: "desc" },
    take: LIMIT_PER_KIND,
    select: {
      sessionId: true,
      createdAt: true,
      firstName: true,
      lastName: true,
      accessInviteCode: true,
      candidateFolderKey: true,
      answers: true,
      profReport: true,
    },
  });
  return rows
    .filter((row) => _jsonKeyCount(row.answers) > 0 && !_hasJsonReport(row.profReport))
    .map((row) =>
      _toRow({
        kind: "prof_sb_education",
        kindLabel: TEST_KIND_LABELS.prof_sb_education,
        sessionId: row.sessionId,
        createdAt: row.createdAt,
        firstName: row.firstName,
        lastName: row.lastName,
        accessInviteCode: row.accessInviteCode,
        candidateFolderKey: row.candidateFolderKey,
        answers: row.answers,
      })
    );
}

/**
 * Коды «Пройден» без сохранённых ответов (частый фантом в приглашениях).
 * Учитывает и submissions с тем же ФИО без привязанного кода (сироты sync).
 */
async function _listUsedInvitesWithoutAnswers(): Promise<OrphanSubmissionRow[]> {
  const invites = await prisma.accessInvite.findMany({
    where: { usedAt: { not: null } },
    orderBy: { usedAt: "desc" },
    take: 400,
    select: {
      code: true,
      testKind: true,
      usedAt: true,
      createdAt: true,
      candidateFolderKey: true,
      candidateLastName: true,
      candidateFirstName: true,
      candidateMiddleName: true,
    },
  });

  const relevant = invites.filter((invite) => _isStandaloneOrAuditInvite(invite.testKind));
  const codes = relevant.map((invite) => invite.code);
  const codesWithAnswers = await _codesThatHaveAnswers(codes);
  const namesWithAnswers = await _namesThatHaveAnswers(
    relevant
      .filter((invite) => !codesWithAnswers.has(invite.code))
      .map((invite) => ({
        firstName: invite.candidateFirstName,
        lastName: invite.candidateLastName,
        notBefore: invite.createdAt,
      }))
  );

  const out: OrphanSubmissionRow[] = [];
  for (const invite of relevant) {
    if (codesWithAnswers.has(invite.code)) {
      continue;
    }
    const nameKey = _personNameKey(invite.candidateLastName, invite.candidateFirstName);
    if (nameKey !== null && namesWithAnswers.has(nameKey)) {
      // Ответы есть под ФИО без кода — это отдельная orphan-сессия, не «пустой код».
      continue;
    }
    const name = [invite.candidateLastName, invite.candidateFirstName, invite.candidateMiddleName]
      .filter(Boolean)
      .join(" ")
      .trim();
    out.push({
      kind: "invite_used_empty",
      kindLabel: `${_inviteKindLabel(invite.testKind)} · код без ответов`,
      sessionId: `invite:${invite.code}`,
      personName: name || "—",
      createdAt: (invite.usedAt ?? new Date()).toISOString(),
      accessInviteCode: invite.code,
      candidateFolderKey: invite.candidateFolderKey,
      answerKeyCount: 0,
      hasReport: false,
      unbound: invite.candidateFolderKey === null,
    });
  }
  return out;
}

function _personNameKey(lastName: string | null, firstName: string | null): string | null {
  const last = (lastName ?? "").trim().toLowerCase();
  const first = (firstName ?? "").trim().toLowerCase();
  if (last.length === 0 || first.length === 0) {
    return null;
  }
  return `${last}|${first}`;
}

/**
 * ФИО с непустыми answers (в т.ч. без accessInviteCode) — чтобы не дублировать «код без ответов».
 */
async function _namesThatHaveAnswers(
  people: ReadonlyArray<{
    firstName: string | null;
    lastName: string | null;
    notBefore: Date;
  }>
): Promise<Set<string>> {
  const keys = new Set<string>();
  const unique = new Map<string, Date>();
  for (const person of people) {
    const key = _personNameKey(person.lastName, person.firstName);
    if (key === null) {
      continue;
    }
    const prev = unique.get(key);
    if (prev === undefined || person.notBefore < prev) {
      unique.set(key, person.notBefore);
    }
  }
  if (unique.size === 0) {
    return keys;
  }

  const orClauses: Prisma.AuditSubmissionWhereInput[] = [];
  for (const [key, notBefore] of unique) {
    const [lastName, firstName] = key.split("|");
    orClauses.push({
      lastName: { equals: lastName, mode: "insensitive" },
      firstName: { equals: firstName, mode: "insensitive" },
      createdAt: { gte: notBefore },
    });
  }

  const rows = await prisma.auditSubmission.findMany({
    where: { OR: orClauses },
    select: { firstName: true, lastName: true, answers: true },
    take: 2000,
  });
  for (const row of rows) {
    if (_jsonKeyCount(row.answers) === 0) {
      continue;
    }
    const key = _personNameKey(row.lastName, row.firstName);
    if (key !== null) {
      keys.add(key);
    }
  }
  return keys;
}

async function _codesThatHaveAnswers(codes: ReadonlyArray<string>): Promise<Set<string>> {
  if (codes.length === 0) {
    return new Set();
  }
  const [audit, specialist, burnout, attestation, prof] = await Promise.all([
    prisma.auditSubmission.findMany({
      where: { accessInviteCode: { in: [...codes] } },
      select: { accessInviteCode: true, answers: true },
    }),
    prisma.specialistScreeningSubmission.findMany({
      where: { accessInviteCode: { in: [...codes] } },
      select: { accessInviteCode: true, answers: true },
    }),
    prisma.burnoutSubmission.findMany({
      where: { accessInviteCode: { in: [...codes] } },
      select: { accessInviteCode: true, answers: true },
    }),
    prisma.attestationSubmission.findMany({
      where: { accessInviteCode: { in: [...codes] } },
      select: { accessInviteCode: true, answers: true },
    }),
    prisma.profSbEducationSubmission.findMany({
      where: { accessInviteCode: { in: [...codes] } },
      select: { accessInviteCode: true, answers: true },
    }),
  ]);

  const found = new Set<string>();
  for (const row of [...audit, ...specialist, ...burnout, ...attestation, ...prof]) {
    if (!row.accessInviteCode || _jsonKeyCount(row.answers) === 0) {
      continue;
    }
    found.add(row.accessInviteCode);
  }
  return found;
}

function _isStandaloneOrAuditInvite(testKind: string): boolean {
  return (
    isAuditAccessTestKind(testKind) ||
    isSpecialistScreeningTestKind(testKind) ||
    isBurnoutTestKind(testKind) ||
    isAttestationTestKind(testKind) ||
    isProfSbEducationTestKind(testKind)
  );
}

function _inviteKindLabel(testKind: string): string {
  if (isAuditAccessTestKind(testKind)) {
    return ADMIN_EMPLOYEE_ASSESSMENT_LABEL;
  }
  if (testKind in TEST_KIND_LABELS) {
    return TEST_KIND_LABELS[testKind as TestKind];
  }
  return testKind;
}

function _toRow(input: {
  kind: Exclude<OrphanSubmissionKind, "invite_used_empty">;
  kindLabel: string;
  sessionId: string;
  createdAt: Date;
  firstName: string;
  lastName: string;
  accessInviteCode: string | null;
  candidateFolderKey: string | null;
  answers: unknown;
}): OrphanSubmissionRow {
  return {
    kind: input.kind,
    kindLabel: input.kindLabel,
    sessionId: input.sessionId,
    personName: `${input.lastName} ${input.firstName}`.trim(),
    createdAt: input.createdAt.toISOString(),
    accessInviteCode: input.accessInviteCode,
    candidateFolderKey: input.candidateFolderKey,
    answerKeyCount: _jsonKeyCount(input.answers),
    hasReport: false,
    unbound: input.candidateFolderKey === null,
  };
}

function _hasJsonReport(value: unknown): boolean {
  return value !== null && value !== undefined;
}

function _jsonKeyCount(value: unknown): number {
  if (value === null || typeof value !== "object") {
    return 0;
  }
  return Object.keys(value as object).length;
}
