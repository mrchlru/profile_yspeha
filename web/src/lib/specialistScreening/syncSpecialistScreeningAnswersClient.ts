import { screeningClientLog } from "@/lib/logging/screeningClientLog";
import { shortSessionRef } from "@/lib/logging/screeningSessionRef";
import { flushDebouncedSync, queueDebouncedSync } from "@/lib/sync/queueDebouncedSync";
import { SessionStateError } from "@/lib/sync/sessionStateError";
import { postJsonRequireOnline } from "@/lib/sync/unstableConnection";
import { useFormStore } from "@/store/useFormStore";
import { useSpecialistScreeningFormStore } from "@/store/useSpecialistScreeningFormStore";

const SYNC_KEY = "specialist_screening";

/**
 * Фоновое сохранение ответов спецскрининга после каждого изменения.
 */
export function queueSpecialistScreeningAnswersSync(): void {
  queueDebouncedSync(SYNC_KEY, () => syncSpecialistScreeningAnswersNow(), 700);
}

/**
 * Сбрасывает debounce перед финальным sync / уходом со страницы.
 */
export async function flushSpecialistScreeningAnswersSync(): Promise<void> {
  await flushDebouncedSync(SYNC_KEY);
}

/**
 * Сохраняет ответы скрининга специалиста на сервер.
 */
export async function syncSpecialistScreeningAnswersNow(): Promise<void> {
  const screening = useSpecialistScreeningFormStore.getState();
  const form = useFormStore.getState();
  const accessCode = (screening.accessCodeSnapshot ?? form.validatedAccessCode ?? "").trim();

  if (!screening.sessionId || accessCode.length < 8) {
    screeningClientLog("specialist_sync_skipped_no_session", {
      hasSession: screening.sessionId ? "1" : "0",
      hasCode: accessCode.length >= 8 ? "1" : "0",
    });
    throw new SessionStateError();
  }
  if (screening.firstName.trim().length === 0 || screening.lastName.trim().length === 0) {
    screeningClientLog("specialist_sync_skipped_no_name", {
      sessionRef: shortSessionRef(screening.sessionId),
    });
    throw new SessionStateError(
      "Не указаны фамилия или имя. Вернитесь на введение ФИО и продолжите тест."
    );
  }
  if (Object.keys(screening.answers).length === 0) {
    return;
  }

  await postJsonRequireOnline("/api/specialist-screening/sync-answers", {
    sessionId: screening.sessionId,
    accessCode,
    firstName: screening.firstName.trim(),
    lastName: screening.lastName.trim(),
    answers: screening.answers,
    personalDataConsent: screening.personalDataConsent,
    consentRecordedAt: screening.consentRecordedAt ?? undefined,
  });
  screeningClientLog("specialist_sync_ok", {
    sessionRef: shortSessionRef(screening.sessionId),
  });
}
