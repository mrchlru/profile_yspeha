import { Prisma } from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";

export type LockedSubmissionTable =
  | "audit_submission"
  | "burnout_submission"
  | "attestation_submission"
  | "prof_sb_education_submission"
  | "specialist_screening_submission"
  | "screening_submission";

/**
 * Транзакция с блокировкой строки по session_id (FOR UPDATE).
 * Если строки нет — run вызывается с existing=null (создать через create).
 * При P2002 на create — одна повторная попытка.
 */
export async function withLockedSubmission<T>(input: {
  table: LockedSubmissionTable;
  sessionId: string;
  run: (
    tx: Prisma.TransactionClient,
    existing: { answers: unknown } | null
  ) => Promise<T>;
}): Promise<T> {
  try {
    return await _runOnce(input);
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return await _runOnce(input);
    }
    throw err;
  }
}

async function _runOnce<T>(input: {
  table: LockedSubmissionTable;
  sessionId: string;
  run: (
    tx: Prisma.TransactionClient,
    existing: { answers: unknown } | null
  ) => Promise<T>;
}): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRawUnsafe(
      `SELECT 1 FROM ${input.table} WHERE session_id = $1 FOR UPDATE`,
      input.sessionId
    );
    const existing = await _findAnswers(tx, input.table, input.sessionId);
    return input.run(tx, existing);
  });
}

async function _findAnswers(
  tx: Prisma.TransactionClient,
  table: LockedSubmissionTable,
  sessionId: string
): Promise<{ answers: unknown } | null> {
  if (table === "audit_submission") {
    return tx.auditSubmission.findUnique({
      where: { sessionId },
      select: { answers: true },
    });
  }
  if (table === "burnout_submission") {
    return tx.burnoutSubmission.findUnique({
      where: { sessionId },
      select: { answers: true },
    });
  }
  if (table === "attestation_submission") {
    return tx.attestationSubmission.findUnique({
      where: { sessionId },
      select: { answers: true },
    });
  }
  if (table === "prof_sb_education_submission") {
    return tx.profSbEducationSubmission.findUnique({
      where: { sessionId },
      select: { answers: true },
    });
  }
  if (table === "specialist_screening_submission") {
    return tx.specialistScreeningSubmission.findUnique({
      where: { sessionId },
      select: { answers: true },
    });
  }
  // Screening хранит step1–4, не единый answers — для lock достаточно факта строки.
  const row = await tx.screeningSubmission.findUnique({
    where: { sessionId },
    select: { sessionId: true },
  });
  return row ? { answers: null } : null;
}
