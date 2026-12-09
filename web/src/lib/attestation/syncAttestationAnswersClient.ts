import { screeningClientLog } from "@/lib/logging/screeningClientLog";
import { shortSessionRef } from "@/lib/logging/screeningSessionRef";
import { flushDebouncedSync, queueDebouncedSync } from "@/lib/sync/queueDebouncedSync";
import { SessionStateError } from "@/lib/sync/sessionStateError";
import { postJsonRequireOnline } from "@/lib/sync/unstableConnection";
import { useFormStore } from "@/store/useFormStore";
import { useAttestationFormStore } from "@/store/useAttestationFormStore";

const SYNC_KEY = "attestation";

/**
 * Фоновое сохранение ответов аттестации после каждого изменения.
 */
export function queueAttestationAnswersSync(): void {
  queueDebouncedSync(SYNC_KEY, () => syncAttestationAnswersNow(), 700);
}

/**
 * Сбрасывает debounce перед финальным sync / уходом со страницы.
 */
export async function flushAttestationAnswersSync(): Promise<void> {
  await flushDebouncedSync(SYNC_KEY);
}

/**
 * Сохраняет ответы аттестации на сервер.
 */
export async function syncAttestationAnswersNow(): Promise<void> {
  const attestation = useAttestationFormStore.getState();
  const form = useFormStore.getState();
  const accessCode = (attestation.accessCodeSnapshot ?? form.validatedAccessCode ?? "").trim();

  if (!attestation.sessionId || accessCode.length < 8) {
    screeningClientLog("attestation_sync_skipped_no_session", {
      hasSession: attestation.sessionId ? "1" : "0",
      hasCode: accessCode.length >= 8 ? "1" : "0",
    });
    throw new SessionStateError();
  }
  if (
    attestation.firstName.trim().length === 0 ||
    attestation.lastName.trim().length === 0 ||
    attestation.jobTitle.trim().length < 2
  ) {
    screeningClientLog("attestation_sync_skipped_incomplete_identity", {
      sessionRef: shortSessionRef(attestation.sessionId),
    });
    throw new SessionStateError(
      "Не заполнены ФИО или должность. Вернитесь на введение данных и продолжите тест."
    );
  }
  if (Object.keys(attestation.answers).length === 0) {
    return;
  }

  await postJsonRequireOnline("/api/attestation/sync-answers", {
    sessionId: attestation.sessionId,
    accessCode,
    firstName: attestation.firstName.trim(),
    lastName: attestation.lastName.trim(),
    jobTitle: attestation.jobTitle.trim(),
    answers: attestation.answers,
    personalDataConsent: attestation.personalDataConsent,
    consentRecordedAt: attestation.consentRecordedAt ?? undefined,
  });
  screeningClientLog("attestation_sync_ok", {
    sessionRef: shortSessionRef(attestation.sessionId),
  });
}
