import { screeningClientLog } from "@/lib/logging/screeningClientLog";
import { shortSessionRef } from "@/lib/logging/screeningSessionRef";
import { flushDebouncedSync, queueDebouncedSync } from "@/lib/sync/queueDebouncedSync";
import { SessionStateError } from "@/lib/sync/sessionStateError";
import { postJsonRequireOnline } from "@/lib/sync/unstableConnection";
import { useAuditFormStore } from "@/store/useAuditFormStore";
import { useFormStore } from "@/store/useFormStore";

export type ScreeningSyncStep = 1 | 2 | 3 | 4;

function _screeningSyncKey(step: ScreeningSyncStep): string {
  return `screening:${step}`;
}

/**
 * Фоновое сохранение шага скрининга после каждого изменения данных.
 */
export function queueScreeningStepSync(step: ScreeningSyncStep): void {
  queueDebouncedSync(_screeningSyncKey(step), () => syncScreeningStepNow(step), 700);
}

/**
 * Сбрасывает debounce шага перед принудительным sync.
 */
export async function flushScreeningStepSync(step: ScreeningSyncStep): Promise<void> {
  await flushDebouncedSync(_screeningSyncKey(step));
}

/**
 * Сохраняет шаг скрининга на сервер; при ошибке сети бросает исключение.
 */
export async function syncScreeningStepNow(step: ScreeningSyncStep): Promise<void> {
  await _syncScreeningStep(step);
}

async function _syncScreeningStep(step: ScreeningSyncStep): Promise<void> {
  const form = useFormStore.getState();
  const audit = useAuditFormStore.getState();
  const accessCode = (form.validatedAccessCode ?? audit.accessCodeSnapshot ?? "").trim();

  const inAuditBattery = audit.batteryId !== null && audit.sessionId !== null;
  const sessionId =
    inAuditBattery && step === 4 ? audit.sessionId : form.sessionId;

  if (!sessionId || accessCode.length < 8) {
    screeningClientLog("screening_step_sync_skipped_no_session", {
      step: String(step),
      hasSession: sessionId ? "1" : "0",
      hasCode: accessCode.length >= 8 ? "1" : "0",
    });
    throw new SessionStateError();
  }

  const profileName =
    form.profileName.trim() ||
    [audit.lastName, audit.firstName].filter((part) => part.trim().length > 0).join(" ").trim();
  if (profileName.length === 0) {
    screeningClientLog("screening_step_sync_skipped_no_name", {
      step: String(step),
      sessionRef: shortSessionRef(sessionId),
    });
    throw new SessionStateError(
      "Не указаны фамилия или имя. Вернитесь на введение ФИО и продолжите тест."
    );
  }

  const stepData =
    step === 1
      ? form.step1Data
      : step === 2
        ? form.step2Data
        : step === 3
          ? form.step3Data
          : form.step4Data;

  const sessionRef = shortSessionRef(sessionId);
  const body = {
    sessionId,
    accessCode,
    profileName,
    step,
    stepData,
    personalDataConsent: form.personalDataConsent || audit.personalDataConsent,
    consentRecordedAt: form.consentRecordedAt ?? audit.consentRecordedAt ?? undefined,
  };

  await postJsonRequireOnline("/api/submit/sync-answers", body);
  screeningClientLog("screening_step_sync_ok", { sessionRef, step: String(step) });
}
