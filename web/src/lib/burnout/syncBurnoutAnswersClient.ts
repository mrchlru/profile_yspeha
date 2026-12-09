import { screeningClientLog } from "@/lib/logging/screeningClientLog";
import { shortSessionRef } from "@/lib/logging/screeningSessionRef";
import { flushDebouncedSync, queueDebouncedSync } from "@/lib/sync/queueDebouncedSync";
import { SessionStateError } from "@/lib/sync/sessionStateError";
import { postJsonRequireOnline } from "@/lib/sync/unstableConnection";
import { useBurnoutFormStore } from "@/store/useBurnoutFormStore";
import { useFormStore } from "@/store/useFormStore";

const SYNC_KEY = "burnout";

/**
 * Фоновое сохранение ответов выгорания после каждого изменения.
 */
export function queueBurnoutAnswersSync(): void {
  queueDebouncedSync(SYNC_KEY, () => syncBurnoutAnswersNow(), 700);
}

/**
 * Сбрасывает debounce перед финальным sync / уходом со страницы.
 */
export async function flushBurnoutAnswersSync(): Promise<void> {
  await flushDebouncedSync(SYNC_KEY);
}

/**
 * Сохраняет ответы теста выгорания на сервер.
 */
export async function syncBurnoutAnswersNow(): Promise<void> {
  const burnout = useBurnoutFormStore.getState();
  const form = useFormStore.getState();
  const accessCode = (burnout.accessCodeSnapshot ?? form.validatedAccessCode ?? "").trim();

  if (!burnout.sessionId || accessCode.length < 8) {
    screeningClientLog("burnout_sync_skipped_no_session", {
      hasSession: burnout.sessionId ? "1" : "0",
      hasCode: accessCode.length >= 8 ? "1" : "0",
    });
    throw new SessionStateError();
  }
  if (burnout.firstName.trim().length === 0 || burnout.lastName.trim().length === 0) {
    screeningClientLog("burnout_sync_skipped_no_name", {
      sessionRef: shortSessionRef(burnout.sessionId),
    });
    throw new SessionStateError(
      "Не указаны фамилия или имя. Вернитесь на введение ФИО и продолжите тест."
    );
  }
  if (Object.keys(burnout.answers).length === 0) {
    return;
  }

  await postJsonRequireOnline("/api/burnout/sync-answers", {
    sessionId: burnout.sessionId,
    accessCode,
    firstName: burnout.firstName.trim(),
    lastName: burnout.lastName.trim(),
    answers: burnout.answers,
    personalDataConsent: burnout.personalDataConsent,
    consentRecordedAt: burnout.consentRecordedAt ?? undefined,
  });
  screeningClientLog("burnout_sync_ok", {
    sessionRef: shortSessionRef(burnout.sessionId),
  });
}
