import { Prisma } from "@/generated/prisma/client";

import type { TestKind } from "@/lib/access/testKinds";
import { isTestKind } from "@/lib/access/testKinds";
import { prisma } from "@/lib/prisma";

export type PreviousAuditSubmissionMatch = {
  sessionId: string;
  createdAt: Date;
  auditReport: unknown;
  /** Сопоставление только по ФИ (обе записи без folderKey). */
  matchedByName: boolean;
};

/**
 * Ищет прошлый замер для YoY: сначала по candidateFolderKey (+ тот же testKind),
 * иначе по assesseeKey только если у обеих записей нет папки.
 */
export async function findPreviousAuditSubmission(input: {
  sessionId: string;
  assesseeKey: string;
  candidateFolderKey: string | null;
  accessInviteCode: string | null;
}): Promise<PreviousAuditSubmissionMatch | null> {
  const currentTestKind = await _resolveTestKind(input.accessInviteCode);

  if (input.candidateFolderKey) {
    const byFolder = await _findByFolderKey({
      sessionId: input.sessionId,
      folderKey: input.candidateFolderKey,
      testKind: currentTestKind,
    });
    if (byFolder !== null) {
      return { ...byFolder, matchedByName: false };
    }
    return null;
  }

  const byName = await prisma.auditSubmission.findFirst({
    where: {
      assesseeKey: input.assesseeKey,
      candidateFolderKey: null,
      NOT: { sessionId: input.sessionId },
      auditReport: { not: Prisma.DbNull },
    },
    orderBy: { createdAt: "desc" },
    select: { sessionId: true, createdAt: true, auditReport: true },
  });
  if (byName === null) {
    return null;
  }
  return { ...byName, matchedByName: true };
}

async function _resolveTestKind(accessInviteCode: string | null): Promise<TestKind | null> {
  if (!accessInviteCode) {
    return null;
  }
  const row = await prisma.accessInvite.findFirst({
    where: { code: accessInviteCode },
    select: { testKind: true },
  });
  if (row !== null && isTestKind(row.testKind)) {
    return row.testKind;
  }
  return null;
}

async function _findByFolderKey(input: {
  sessionId: string;
  folderKey: string;
  testKind: TestKind | null;
}): Promise<{ sessionId: string; createdAt: Date; auditReport: unknown } | null> {
  const candidates = await prisma.auditSubmission.findMany({
    where: {
      candidateFolderKey: input.folderKey,
      NOT: { sessionId: input.sessionId },
      auditReport: { not: Prisma.DbNull },
    },
    orderBy: { createdAt: "desc" },
    take: 40,
    select: {
      sessionId: true,
      createdAt: true,
      auditReport: true,
      accessInviteCode: true,
    },
  });
  if (candidates.length === 0) {
    return null;
  }
  if (input.testKind === null) {
    return candidates[0];
  }

  const codes = [
    ...new Set(
      candidates
        .map((row) => row.accessInviteCode)
        .filter((code): code is string => typeof code === "string" && code.length > 0)
    ),
  ];
  if (codes.length === 0) {
    return candidates[0];
  }

  const invites = await prisma.accessInvite.findMany({
    where: { code: { in: codes } },
    select: { code: true, testKind: true },
  });
  const kindByCode = new Map(invites.map((row) => [row.code, row.testKind]));
  const sameKind = candidates.find((row) => {
    if (!row.accessInviteCode) {
      return false;
    }
    return kindByCode.get(row.accessInviteCode) === input.testKind;
  });
  return sameKind ?? candidates[0];
}
