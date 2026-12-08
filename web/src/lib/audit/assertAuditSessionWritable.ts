import { normalizeAccessCode } from "@/lib/access/accessCode";
import { auditSubmissionHasReport } from "@/lib/admin/auditReportActivityAt";
import { prisma } from "@/lib/prisma";

export type AuditSessionWriteGuard =
  | { ok: true }
  | {
      ok: false;
      code: "session_already_completed" | "session_invite_mismatch";
      error: string;
    };

/**
 * Запрещает писать ответы в чужую или уже закрытую сессию аудита.
 */
export async function assertAuditSessionWritable(input: {
  sessionId: string;
  accessCode: string;
  /** Для submit: разрешить идемпотентный повтор той же сессии того же кода. */
  allowIdempotentResubmit?: boolean;
}): Promise<AuditSessionWriteGuard> {
  const code = normalizeAccessCode(input.accessCode);
  const existing = await prisma.auditSubmission.findUnique({
    where: { sessionId: input.sessionId },
    select: {
      auditReport: true,
      accessInviteCode: true,
    },
  });
  if (existing === null) {
    return { ok: true };
  }

  const boundCode = existing.accessInviteCode
    ? normalizeAccessCode(existing.accessInviteCode)
    : null;
  if (boundCode !== null && boundCode !== code) {
    return {
      ok: false,
      code: "session_invite_mismatch",
      error: "SESSION_INVITE_MISMATCH",
    };
  }

  if (!auditSubmissionHasReport(existing.auditReport)) {
    return { ok: true };
  }

  // Идемпотентный повтор submit только для той же привязанной сессии того же кода.
  if (input.allowIdempotentResubmit === true && boundCode === code) {
    return { ok: true };
  }

  return {
    ok: false,
    code: "session_already_completed",
    error: "SESSION_ALREADY_COMPLETED",
  };
}
