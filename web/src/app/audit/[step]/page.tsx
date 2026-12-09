"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { StepLayout } from "@/components/StepLayout";
import { AuditTestIntro } from "@/components/audit/AuditTestIntro";
import { AuditStepQuestionsRouter } from "@/components/audit/AuditStepQuestionsRouter";
import { AuditStepTimerHost } from "@/components/audit/AuditStepTimerHost";
import { OdIdentityCheckOverlay } from "@/components/identity/OdIdentityCheckOverlay";
import { useAuditStepReady } from "@/hooks/useAuditAccessGate";
import { useAuditFormStore } from "@/store/useAuditFormStore";
import { useFormStore } from "@/store/useFormStore";
import {
  AUDIT_TOTAL_STEPS,
  getAuditStepByIndex,
  getAuditStepBySlug,
  getNextAuditStep,
} from "@/lib/audit/auditSteps";
import {
  getAuditBatteryById,
  getNextBatteryStepIndexFromSequence,
  getBatterySequenceStepProgress,
} from "@/lib/audit/auditBatteries";
import { getBatteryNextRouteAfterStep } from "@/lib/audit/batteryNavigation";
import { getAuditIntroText } from "@/lib/audit/auditIntros";
import type { AuditStepConfig } from "@/lib/audit/auditTypes";
import {
  buildOdIdentityChallenge,
  isOdIdentityQuestionnaireComplete,
  pickRandomOdIdentityField,
} from "@/lib/identity/odIdentityCheck";
import { needsOdIdentityQuestionnaire } from "@/lib/identity/needsOdIdentityQuestionnaire";
import { postIdentityCheckEvent } from "@/lib/identity/postIdentityCheckEvent";
import { shouldShowOdIdentityCheck } from "@/lib/identity/shouldShowOdIdentityCheck";
import type { OdIdentityChallenge } from "@/lib/identity/odIdentityTypes";
import type { OdIdentityCheckOutcome } from "@/lib/identity/odIdentityTypes";
import { readProctorStepContext } from "@/lib/proctor/proctorStepContext";
import { navigateAfterFormPersistWhenSynced } from "@/lib/navigateAfterFormPersist";
import { StepSaveErrorNotice } from "@/components/StepSaveErrorNotice";
import { awaitStepTransitionClientSync } from "@/lib/sync/flushClientSync";
import { formatStepSaveError } from "@/lib/sync/formatStepSaveError";
import { scrollPageToTop } from "@/lib/scrollPageToTop";

/**
 * Динамическая страница шага аудита. Маршрут: `/audit/<slug>`.
 */
export default function AuditStepPage(): React.ReactElement {
  const router = useRouter();
  const params = useParams<{ step: string }>();
  const slug = typeof params.step === "string" ? params.step : "";
  const step = useMemo(() => getAuditStepBySlug(slug), [slug]);

  const stepIndex = step?.stepIndex ?? 0;
  const stepReady = useAuditStepReady(stepIndex);
  const markStepReached = useAuditFormStore((s) => s.markStepReached);
  const markStepCompleted = useAuditFormStore((s) => s.markStepCompleted);
  const clearStepTimer = useAuditFormStore((s) => s.clearStepTimer);
  const inheritStepTimer = useAuditFormStore((s) => s.inheritStepTimer);
  const batteryId = useAuditFormStore((s) => s.batteryId);
  const batteryStepSequence = useAuditFormStore((s) => s.batteryStepSequence);
  const odIdentityQuestionnaire = useAuditFormStore((s) => s.odIdentityQuestionnaire);
  const odIdentityCheckShownStepIndexes = useAuditFormStore(
    (s) => s.odIdentityCheckShownStepIndexes
  );
  const markOdIdentityCheckShown = useAuditFormStore((s) => s.markOdIdentityCheckShown);
  const sessionId = useAuditFormStore((s) => s.sessionId);
  const accessCodeSnapshot = useAuditFormStore((s) => s.accessCodeSnapshot);
  const activeTestKind = useFormStore((s) => s.activeTestKind);
  const validatedAccessCode = useFormStore((s) => s.validatedAccessCode);

  const battery =
    batteryId !== null ? getAuditBatteryById(batteryId) : null;
  const sequenceProgress =
    batteryStepSequence !== null
      ? getBatterySequenceStepProgress(batteryStepSequence, stepIndex)
      : null;
  const displayTotalSteps = sequenceProgress?.totalSteps ?? AUDIT_TOTAL_STEPS;
  const displayStepIndex = sequenceProgress?.stepNumber ?? stepIndex;

  const stepSaveLockRef = useRef(false);
  const [phase, setPhase] = useState<"intro" | "questions">(() =>
    step?.joinPreviousStep === true ? "questions" : "intro"
  );
  const [identityChallenge, setIdentityChallenge] = useState<OdIdentityChallenge | null>(
    null
  );
  const [stepSaveError, setStepSaveError] = useState<string | null>(null);
  const [stepSaveInFlight, setStepSaveInFlight] = useState(false);

  useEffect(() => {
    if (step === null) {
      return;
    }
    const nextPhase = step.joinPreviousStep === true ? "questions" : "intro";
    setPhase(nextPhase);
    // Intro всегда перечитывают заново: старый timerStartedAt иначе
    // мгновенно сжигает фазу вопросов после «Далее» (остаток от прошлого кода/reload).
    // Это сознательный trade-off: reload на timed-шаге даёт полный лимит снова.
    if (nextPhase === "intro") {
      clearStepTimer(step.stepIndex);
      const paired = getNextAuditStep(step.stepIndex);
      if (paired?.joinPreviousStep === true) {
        clearStepTimer(paired.stepIndex);
      }
    }
    setIdentityChallenge(null);
    scrollPageToTop();
  }, [clearStepTimer, slug, step]);

  useEffect(() => {
    if (step === null) {
      router.replace("/audit/intro");
    }
  }, [router, step]);

  useEffect(() => {
    if (!stepReady || step === null) {
      return;
    }
    if (
      needsOdIdentityQuestionnaire({
        batteryId,
        testKind: activeTestKind,
        isReturningSession: false,
        questionnaire: odIdentityQuestionnaire,
      })
    ) {
      router.replace("/audit/questionnaire");
    }
  }, [
    activeTestKind,
    batteryId,
    odIdentityQuestionnaire,
    router,
    step,
    stepReady,
  ]);

  useEffect(() => {
    if (!stepReady || step === null) {
      return;
    }
    markStepReached(step.stepIndex);
  }, [markStepReached, step, stepReady]);

  const handleCompleteStep = useCallback(
    (completedStep: AuditStepConfig) => {
      if (stepSaveLockRef.current) {
        return;
      }
      let next = getNextAuditStep(completedStep.stepIndex);
      if (battery !== null && batteryStepSequence !== null) {
        const nextIndex = getNextBatteryStepIndexFromSequence(
          batteryStepSequence,
          completedStep.stepIndex
        );
        next = nextIndex !== null ? getAuditStepByIndex(nextIndex) : null;
      }

      void (async () => {
        stepSaveLockRef.current = true;
        setStepSaveInFlight(true);
        setStepSaveError(null);
        try {
          // Сначала сервер, потом unlock шага — иначе при сбое sync шаг уже «пройден».
          await awaitStepTransitionClientSync({
            auditStepIndex: completedStep.stepIndex,
          });

          if (next !== null && next.joinPreviousStep === true) {
            inheritStepTimer(completedStep.stepIndex, next.stepIndex);
          }
          clearStepTimer(completedStep.stepIndex);
          markStepCompleted(completedStep.stepIndex);

          if (battery !== null && batteryStepSequence !== null) {
            const nextRoute = getBatteryNextRouteAfterStep(
              batteryStepSequence,
              completedStep.stepIndex
            );
            if (nextRoute !== null) {
              await navigateAfterFormPersistWhenSynced(router, nextRoute, async () => {});
              return;
            }
            await navigateAfterFormPersistWhenSynced(router, "/audit/finish", async () => {});
            return;
          }
          if (next !== null) {
            await navigateAfterFormPersistWhenSynced(router, `/audit/${next.slug}`, async () => {});
            return;
          }
          await navigateAfterFormPersistWhenSynced(router, "/audit/finish", async () => {});
        } catch (err) {
          setStepSaveError(formatStepSaveError(err));
        } finally {
          stepSaveLockRef.current = false;
          setStepSaveInFlight(false);
        }
      })();
    },
    [battery, batteryStepSequence, clearStepTimer, inheritStepTimer, markStepCompleted, router]
  );

  const proceedToQuestions = useCallback((): void => {
    scrollPageToTop();
    setPhase("questions");
  }, []);

  const reportIdentityFailure = useCallback(
    (challenge: OdIdentityChallenge, outcome: Exclude<OdIdentityCheckOutcome, "passed">) => {
      const accessCode = (accessCodeSnapshot ?? validatedAccessCode ?? "").trim();
      if (sessionId === null || accessCode.length < 8) {
        return;
      }
      const stepLabel = readProctorStepContext()?.stepLabel ?? null;
      postIdentityCheckEvent({
        sessionId,
        accessCode,
        fieldId: challenge.fieldId,
        fieldLabel: challenge.fieldLabel,
        outcome,
        stepLabel,
      });
    },
    [accessCodeSnapshot, sessionId, validatedAccessCode]
  );

  const handleIdentityCheckComplete = useCallback(
    (outcome: OdIdentityCheckOutcome) => {
      if (step === null || identityChallenge === null) {
        return;
      }
      markOdIdentityCheckShown(step.stepIndex);
      setIdentityChallenge(null);
      if (outcome !== "passed") {
        reportIdentityFailure(identityChallenge, outcome);
      }
      proceedToQuestions();
    },
    [
      identityChallenge,
      markOdIdentityCheckShown,
      proceedToQuestions,
      reportIdentityFailure,
      step,
    ]
  );

  function handleProceedToQuestions(): void {
    if (step === null) {
      return;
    }
    if (!isOdIdentityQuestionnaireComplete(odIdentityQuestionnaire)) {
      proceedToQuestions();
      return;
    }
    const questionnaire = odIdentityQuestionnaire;
    if (
      shouldShowOdIdentityCheck({
        batteryId,
        questionnaire,
        stepIndex: step.stepIndex,
        shownStepIndexes: odIdentityCheckShownStepIndexes,
        joinPreviousStep: step.joinPreviousStep === true,
        sessionId,
      })
    ) {
      const field = pickRandomOdIdentityField(questionnaire);
      setIdentityChallenge(buildOdIdentityChallenge(questionnaire, field));
      return;
    }
    proceedToQuestions();
  }

  if (step === null) {
    return (
      <StepLayout>
        <div className="flex flex-1 items-center justify-center px-4 text-[18px] text-[#5F5E5E]">
          Загрузка…
        </div>
      </StepLayout>
    );
  }

  if (!stepReady) {
    return (
      <StepLayout>
        <div className="flex flex-1 items-center justify-center px-4 text-[18px] text-[#5F5E5E]">
          Загрузка…
        </div>
      </StepLayout>
    );
  }

  const intro = getAuditIntroText(step.introKey);
  const onCompleteThisStep = (): void => handleCompleteStep(step);

  return (
    <StepLayout>
      <StepSaveErrorNotice message={stepSaveError} saving={stepSaveInFlight} />
      {identityChallenge !== null ? (
        <OdIdentityCheckOverlay
          challenge={identityChallenge}
          onComplete={handleIdentityCheckComplete}
        />
      ) : null}

      {phase === "intro" ? (
        <AuditTestIntro
          stepIndex={displayStepIndex}
          totalSteps={displayTotalSteps}
          intro={intro}
          onProceed={handleProceedToQuestions}
        />
      ) : step.timerSeconds !== null ? (
        <AuditStepTimerHost
          stepIndex={step.stepIndex}
          totalSeconds={step.timerSeconds}
          onExpire={onCompleteThisStep}
        >
          {(timerBadge) => (
            <AuditStepQuestionsRouter
              step={step}
              displayStepIndex={displayStepIndex}
              totalSteps={displayTotalSteps}
              onComplete={onCompleteThisStep}
              rightSlot={timerBadge}
            />
          )}
        </AuditStepTimerHost>
      ) : (
        <AuditStepQuestionsRouter
          step={step}
          displayStepIndex={displayStepIndex}
          totalSteps={displayTotalSteps}
          onComplete={onCompleteThisStep}
        />
      )}
    </StepLayout>
  );
}
