import { screeningClientLog } from "@/lib/logging/screeningClientLog";
import { shortSessionRef } from "@/lib/logging/screeningSessionRef";
import { flushDebouncedSync, queueDebouncedSync } from "@/lib/sync/queueDebouncedSync";
import { SessionStateError } from "@/lib/sync/sessionStateError";
import { postJsonRequireOnline } from "@/lib/sync/unstableConnection";
import { useFormStore } from "@/store/useFormStore";
import { useProfSbEducationFormStore } from "@/store/useProfSbEducationFormStore";

const SYNC_KEY = "prof_sb_education";

/**
 * Фоновое сохранение анкеты ПРОФ СБ после каждого изменения.
 */
export function queueProfSbEducationAnswersSync(): void {
  queueDebouncedSync(SYNC_KEY, () => syncProfSbEducationAnswersNow(), 700);
}

/**
 * Сбрасывает debounce перед финальным sync / уходом со страницы.
 */
export async function flushProfSbEducationAnswersSync(): Promise<void> {
  await flushDebouncedSync(SYNC_KEY);
}

/**
 * Сохраняет черновик анкеты ПРОФ СБ на сервер (включая step4Data из form store).
 */
export async function syncProfSbEducationAnswersNow(): Promise<void> {
  const prof = useProfSbEducationFormStore.getState();
  const form = useFormStore.getState();
  const accessCode = (prof.accessCodeSnapshot ?? form.validatedAccessCode ?? "").trim();

  if (!prof.sessionId || accessCode.length < 8) {
    screeningClientLog("prof_sb_sync_skipped_no_session", {
      hasSession: prof.sessionId ? "1" : "0",
      hasCode: accessCode.length >= 8 ? "1" : "0",
    });
    throw new SessionStateError();
  }
  if (prof.firstName.trim().length === 0 || prof.lastName.trim().length === 0) {
    screeningClientLog("prof_sb_sync_skipped_no_name", {
      sessionRef: shortSessionRef(prof.sessionId),
    });
    throw new SessionStateError(
      "Не указаны фамилия или имя. Вернитесь на введение ФИО и продолжите тест."
    );
  }

  const answers = {
    ...prof.answers,
    source: prof.answers.source ?? "standalone_step4",
    step4Data: form.step4Data,
  };

  await postJsonRequireOnline("/api/prof-sb-education/sync-answers", {
    sessionId: prof.sessionId,
    accessCode,
    firstName: prof.firstName.trim(),
    lastName: prof.lastName.trim(),
    answers,
    personalDataConsent: prof.personalDataConsent,
    consentRecordedAt: prof.consentRecordedAt ?? undefined,
  });
  screeningClientLog("prof_sb_sync_ok", {
    sessionRef: shortSessionRef(prof.sessionId),
  });
}
