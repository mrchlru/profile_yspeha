import { normalizeAccessCode } from "@/lib/access/accessCode";
import { auditSubmissionHasReport } from "@/lib/admin/auditReportActivityAt";
import { prisma } from "@/lib/prisma";

export type SessionWriteKind =
  | "audit"
  | "burnout"
  | "attestation"
  | "prof_sb_education"
  | "specialist_screening"
  | "screening";

export type SessionWriteGuard =
  | { ok: true; alreadyCompleted?: boolean }
  | {
      ok: false;
      code: "session_already_completed" | "session_invite_mismatch";
      error: string;
    };

type RowShape = {
  accessInviteCode: string | null;
  report: unknown;
};

/**
 * Запрещает писать ответы в чужую или уже закрытую сессию.
 */
export async function assertSessionWritable(input: {
  kind: SessionWriteKind;
  sessionId: string;
  accessCode: string;
  /** Submit: идемпотентный повтор той же сессии того же кода. */
  allowIdempotentResubmit?: boolean;
}): Promise<SessionWriteGuard> {
  const code = normalizeAccessCode(input.accessCode);
  const row = await _loadRow(input.kind, input.sessionId);
  if (row === null) {
    return { ok: true };
  }

  const boundCode = row.accessInviteCode
    ? normalizeAccessCode(row.accessInviteCode)
    : null;
  if (boundCode !== null && boundCode !== code) {
    return {
      ok: false,
      code: "session_invite_mismatch",
      error: "SESSION_INVITE_MISMATCH",
    };
  }

  if (!_hasReport(row.report)) {
    return { ok: true };
  }

  if (input.allowIdempotentResubmit === true && boundCode === code) {
    return { ok: true, alreadyCompleted: true };
  }

  return {
    ok: false,
    code: "session_already_completed",
    error: "SESSION_ALREADY_COMPLETED",
  };
}

async function _loadRow(kind: SessionWriteKind, sessionId: string): Promise<RowShape | null> {
  if (kind === "audit") {
    const row = await prisma.auditSubmission.findUnique({
      where: { sessionId },
      select: { accessInviteCode: true, auditReport: true },
    });
    return row ? { accessInviteCode: row.accessInviteCode, report: row.auditReport } : null;
  }
  if (kind === "burnout") {
    const row = await prisma.burnoutSubmission.findUnique({
      where: { sessionId },
      select: { accessInviteCode: true, burnoutReport: true },
    });
    return row ? { accessInviteCode: row.accessInviteCode, report: row.burnoutReport } : null;
  }
  if (kind === "attestation") {
    const row = await prisma.attestationSubmission.findUnique({
      where: { sessionId },
      select: { accessInviteCode: true, attestationReport: true },
    });
    return row
      ? { accessInviteCode: row.accessInviteCode, report: row.attestationReport }
      : null;
  }
  if (kind === "prof_sb_education") {
    const row = await prisma.profSbEducationSubmission.findUnique({
      where: { sessionId },
      select: { accessInviteCode: true, profReport: true },
    });
    return row ? { accessInviteCode: row.accessInviteCode, report: row.profReport } : null;
  }
  if (kind === "specialist_screening") {
    const row = await prisma.specialistScreeningSubmission.findUnique({
      where: { sessionId },
      select: { accessInviteCode: true, specialistScreeningReport: true },
    });
    return row
      ? {
          accessInviteCode: row.accessInviteCode,
          report: row.specialistScreeningReport,
        }
      : null;
  }
  const row = await prisma.screeningSubmission.findUnique({
    where: { sessionId },
    select: { accessInviteCode: true, kotReport: true },
  });
  return row ? { accessInviteCode: row.accessInviteCode, report: row.kotReport } : null;
}

function _hasReport(value: unknown): boolean {
  return auditSubmissionHasReport(value);
}
