import {
  assertSessionWritable,
  type SessionWriteGuard,
} from "@/lib/submission/assertSessionWritable";

export type AuditSessionWriteGuard = SessionWriteGuard;

/**
 * Запрещает писать ответы в чужую или уже закрытую сессию аудита.
 */
export async function assertAuditSessionWritable(input: {
  sessionId: string;
  accessCode: string;
  allowIdempotentResubmit?: boolean;
}): Promise<AuditSessionWriteGuard> {
  return assertSessionWritable({
    kind: "audit",
    sessionId: input.sessionId,
    accessCode: input.accessCode,
    allowIdempotentResubmit: input.allowIdempotentResubmit,
  });
}
