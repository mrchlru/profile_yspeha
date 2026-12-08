import { screeningClientLog } from "@/lib/logging/screeningClientLog";
import { shortSessionRef } from "@/lib/logging/screeningSessionRef";
import { generateSessionId } from "@/lib/sessionId";
import {
  UnstableConnectionError,
  assertBrowserOnline,
} from "@/lib/sync/unstableConnection";
import { useAuditFormStore } from "@/store/useAuditFormStore";
import { useFormStore } from "@/store/useFormStore";

/**
 * Сохраняет ответы шага аудита на сервер; без сети переход блокируется.
 * Если сервер отклонил запись в уже закрытую/чужую сессию — выпускает новый sessionId и повторяет один раз.
 */
export async function syncAuditStepAnswersNow(stepIndex: number): Promise<void> {
  const audit = useAuditFormStore.getState();
  const form = useFormStore.getState();
  const accessCode = (audit.accessCodeSnapshot ?? form.validatedAccessCode ?? "").trim();
  if (!audit.sessionId || accessCode.length < 8) {
    return;
  }
  if (audit.firstName.trim().length === 0 || audit.lastName.trim().length === 0) {
    return;
  }

  const stepAnswers = audit.answers[stepIndex];
  if (!stepAnswers || Object.keys(stepAnswers).length === 0) {
    return;
  }

  const bodyBase = {
    accessCode,
    firstName: audit.firstName.trim(),
    lastName: audit.lastName.trim(),
    stepIndex,
    stepAnswers,
    personalDataConsent: audit.personalDataConsent,
    consentRecordedAt: audit.consentRecordedAt ?? undefined,
  };

  const firstSessionId = audit.sessionId;
  const first = await _postSyncAnswers({ ...bodyBase, sessionId: firstSessionId });
  if (first.ok) {
    screeningClientLog("audit_step_sync_ok", {
      sessionRef: shortSessionRef(firstSessionId),
      step: String(stepIndex),
    });
    return;
  }

  if (!_isSessionIsolationConflict(first)) {
    throw new UnstableConnectionError(
      first.errorMessage.length > 0 ? first.errorMessage : undefined
    );
  }

  const rotatedSessionId = generateSessionId();
  useAuditFormStore.setState({
    sessionId: rotatedSessionId,
    submissionStatus: "idle",
    submitError: null,
  });
  screeningClientLog("audit_session_rotated_on_sync_conflict", {
    prevSessionRef: shortSessionRef(firstSessionId),
    sessionRef: shortSessionRef(rotatedSessionId),
    reason: first.code ?? "conflict",
  });

  const second = await _postSyncAnswers({
    ...bodyBase,
    sessionId: rotatedSessionId,
  });
  if (!second.ok) {
    throw new UnstableConnectionError(
      second.errorMessage.length > 0 ? second.errorMessage : undefined
    );
  }
  screeningClientLog("audit_step_sync_ok", {
    sessionRef: shortSessionRef(rotatedSessionId),
    step: String(stepIndex),
    rotated: "1",
  });
}

/** Не используется: сохранение только при переходе на следующий шаг. */
export function queueAuditStepSync(_stepIndex: number): void {}

/** Не используется: сохранение только при переходе на следующий шаг. */
export function voidAuditStepSyncDebounced(_stepIndex: number, _delayMs: number = 600): void {}

export async function flushAuditDebouncedStepSync(_stepIndex: number): Promise<void> {}

type SyncPostResult =
  | { ok: true }
  | { ok: false; status: number; code: string | null; errorMessage: string };

async function _postSyncAnswers(body: {
  sessionId: string;
  accessCode: string;
  firstName: string;
  lastName: string;
  stepIndex: number;
  stepAnswers: Record<string, unknown>;
  personalDataConsent: boolean;
  consentRecordedAt?: string;
}): Promise<SyncPostResult> {
  assertBrowserOnline();
  let response: Response;
  try {
    response = await fetch("/api/audit/sync-answers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, status: 0, code: null, errorMessage: "" };
  }

  let payload: { ok?: boolean; error?: string; code?: string } = {};
  const text = await response.text();
  if (text.length > 0) {
    try {
      payload = JSON.parse(text) as { ok?: boolean; error?: string; code?: string };
    } catch {
      return {
        ok: false,
        status: response.status,
        code: null,
        errorMessage: "",
      };
    }
  }

  if (response.ok && payload.ok === true) {
    return { ok: true };
  }

  return {
    ok: false,
    status: response.status,
    code: typeof payload.code === "string" ? payload.code : null,
    errorMessage: typeof payload.error === "string" ? payload.error : "",
  };
}

function _isSessionIsolationConflict(result: SyncPostResult): boolean {
  if (result.ok) {
    return false;
  }
  if (result.status !== 409) {
    return false;
  }
  return (
    result.code === "session_already_completed" ||
    result.code === "session_invite_mismatch" ||
    result.errorMessage === "SESSION_ALREADY_COMPLETED" ||
    result.errorMessage === "SESSION_INVITE_MISMATCH"
  );
}
