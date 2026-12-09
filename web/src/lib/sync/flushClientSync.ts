import {
  flushAuditDebouncedStepSync,
  syncAuditStepAnswersNow,
} from "@/lib/audit/syncAuditAnswersClient";
import {
  flushProfSbEducationAnswersSync,
  syncProfSbEducationAnswersNow,
} from "@/lib/profSbEducation/syncProfSbEducationAnswersClient";
import {
  flushScreeningStepSync,
  syncScreeningStepNow,
} from "@/lib/screening/syncScreeningStepClient";
import { useProfSbEducationFormStore } from "@/store/useProfSbEducationFormStore";

export type StepTransitionSyncOptions = {
  auditStepIndex?: number;
  syncScreeningStep4?: boolean;
};

/**
 * Сохраняет шаг на сервере перед переходом; при ошибке сети бросает исключение.
 */
export async function awaitStepTransitionClientSync(
  options: StepTransitionSyncOptions
): Promise<void> {
  if (options.syncScreeningStep4 === true) {
    await flushScreeningStepSync(4);
    const hasProfSession = useProfSbEducationFormStore.getState().sessionId !== null;
    if (hasProfSession) {
      await flushProfSbEducationAnswersSync();
      await syncProfSbEducationAnswersNow();
    }
    // В батарее ОД step4 также уходит в screening/audit session.
    try {
      await syncScreeningStepNow(4);
    } catch (err) {
      if (!hasProfSession) {
        throw err;
      }
      // Standalone ПРОФ СБ без form.sessionId — достаточно prof sync выше.
    }
  }
  if (options.auditStepIndex !== undefined) {
    await flushAuditDebouncedStepSync(options.auditStepIndex);
    await syncAuditStepAnswersNow(options.auditStepIndex);
  }
}