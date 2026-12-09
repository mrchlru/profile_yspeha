import { screeningClientLog } from "@/lib/logging/screeningClientLog";
import { shortSessionRef } from "@/lib/logging/screeningSessionRef";
import { generateSessionId } from "@/lib/sessionId";
import { flushDebouncedSync, queueDebouncedSync } from "@/lib/sync/queueDebouncedSync";
import { SessionStateError } from "@/lib/sync/sessionStateError";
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
    screeningClientLog("audit_step_sync_skipped_no_session", {
      step: String(stepIndex),
      hasSession: audit.sessionId ? "1" : "0",
      hasCode: accessCode.length >= 8 ? "1" : "0",
    });
    throw new SessionStateError();
  }
  if (audit.firstName.trim().length === 0 || audit.lastName.trim().length === 0) {
    screeningClientLog("audit_step_sync_skipped_no_name", {
      step: String(stepIndex),
      sessionRef: shortSessionRef(audit.sessionId),
    });
    throw new SessionStateError(
      "Не указаны фамилия или имя. Вернитесь на введение ФИО и продолжите тест."
    );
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

function _auditSyncKey(stepIndex: number): string {
  return `audit:${stepIndex}`;
}

/**
 * Ставит фоновое сохранение шага после ответа (debounce).
 * Ошибки сети не блокируют UI — блокирует только переход через syncAuditStepAnswersNow.
 */
export function queueAuditStepSync(stepIndex: number): void {
  voidAuditStepSyncDebounced(stepIndex, 700);
}

/**
 * Отложенная запись шага на сервер после каждого ответа.
 */
export function voidAuditStepSyncDebounced(stepIndex: number, delayMs: number = 700): void {
  queueDebouncedSync(_auditSyncKey(stepIndex), () => syncAuditStepAnswersNow(stepIndex), delayMs);
}

/**
 * Сбрасывает debounce и дожидается фонового sync перед уходом со шага.
 */
export async function flushAuditDebouncedStepSync(stepIndex: number): Promise<void> {
  await flushDebouncedSync(_auditSyncKey(stepIndex));
}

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
