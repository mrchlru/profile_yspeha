"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useKotBlockAnswersFromTimer } from "@/components/kot/KotTimeGate";
import { StepSaveErrorNotice } from "@/components/StepSaveErrorNotice";
import { clientSessionRef, screeningClientLog } from "@/lib/logging/screeningClientLog";
import { finalizeKotStep1AfterTimeout } from "@/lib/kot/kotStep1Finalize";
import {
  flushScreeningStepSync,
  syncScreeningStepNow,
} from "@/lib/screening/syncScreeningStepClient";
import { setScreeningMaxStepCookie } from "@/lib/screeningProgressCookie";
import { formatStepSaveError } from "@/lib/sync/formatStepSaveError";
import { useFormStore } from "@/store/useFormStore";

const RETRY_DELAYS_MS = [5000, 10000, 20000] as const;

/**
 * По истечении 20 минут: фиксируем неотвеченные и открываем шаг 2.
 * При ошибке sync — кнопка «Повторить» и автоповтор с backoff / online.
 */
export function KotTimeoutAutoAdvance(): React.ReactElement | null {
  const router = useRouter();
  const blockAnswers = useKotBlockAnswersFromTimer();
  const startedRef = useRef(false);
  const attemptRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const runSyncAndAdvance = useCallback(async (): Promise<void> => {
    setSaving(true);
    setSaveError(null);
    try {
      await flushScreeningStepSync(1);
      await syncScreeningStepNow(1);
      router.replace("/step-2");
    } catch (err) {
      const delay =
        RETRY_DELAYS_MS[Math.min(attemptRef.current, RETRY_DELAYS_MS.length - 1)];
      attemptRef.current += 1;
      setSaveError(formatStepSaveError(err));
      screeningClientLog("kot_timeout_sync_retry_scheduled", {
        attempt: String(attemptRef.current),
        delayMs: String(delay),
      });
      if (retryTimerRef.current !== null) {
        clearTimeout(retryTimerRef.current);
      }
      retryTimerRef.current = setTimeout(() => {
        void runSyncAndAdvance();
      }, delay);
    } finally {
      setSaving(false);
    }
  }, [router]);

  useEffect(() => {
    if (!blockAnswers || startedRef.current) {
      return;
    }
    startedRef.current = true;
    const { step1Data, sessionId, setStep1Data } = useFormStore.getState();
    setStep1Data(finalizeKotStep1AfterTimeout(step1Data));
    screeningClientLog("kot_timeout_auto_advance", {
      sessionRef: clientSessionRef(sessionId) ?? "none",
    });
    setScreeningMaxStepCookie(2);
    void runSyncAndAdvance();

    function onOnline(): void {
      void runSyncAndAdvance();
    }
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
      if (retryTimerRef.current !== null) {
        clearTimeout(retryTimerRef.current);
      }
    };
  }, [blockAnswers, runSyncAndAdvance]);

  if (saveError === null) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-1/2 z-[60] w-[min(92vw,420px)] -translate-x-1/2">
      <StepSaveErrorNotice message={saveError} saving={saving} />
      <button
        type="button"
        className="mt-2 w-full rounded-md bg-[#4A7C6F] px-3 py-2 text-[14px] font-semibold text-white disabled:opacity-60"
        disabled={saving}
        onClick={() => {
          attemptRef.current = 0;
          void runSyncAndAdvance();
        }}
      >
        Повторить сохранение
      </button>
    </div>
  );
}
