import type { AuditAnswersMap, AuditStepAnswers } from "@/lib/audit/auditAnswers";
import {
  getAuditBatteryById,
  getBatteryTotalStepCount,
  type AuditBatteryId,
} from "@/lib/audit/auditBatteries";
import { AUDIT_TOTAL_STEPS, getAuditStepByIndex } from "@/lib/audit/auditSteps";
import { BATTERY_PROF_SB_STEP_MARKER } from "@/lib/audit/batteryStepMarkers";
import { isBatteryWithProfSbId } from "@/lib/audit/isBatteryWithProfSb";
import { isStep4Complete } from "@/lib/validation/stepCompletion";
import type { Step4Data } from "@/lib/step4/step4Types";

export type AuditSubmitReadinessState = {
  batteryId: AuditBatteryId | null;
  batteryStepSequence: number[] | null;
  batterySequenceUnlockedThrough: number;
  answers: AuditAnswersMap;
  step4Data?: Step4Data;
};

/**
 * Есть ли хотя бы один непустой ответ на шаге.
 */
export function auditStepHasAnyAnswer(step: AuditStepAnswers | undefined): boolean {
  if (step === undefined) {
    return false;
  }
  for (const value of Object.values(step)) {
    if (value === null || value === undefined || value === "") {
      continue;
    }
    if (Array.isArray(value) && value.length === 0) {
      continue;
    }
    return true;
  }
  return false;
}

/**
 * Возвращает понятные причины, почему финальный submit аудита заблокирован.
 */
export function describeAuditSubmitBlockers(
  state: AuditSubmitReadinessState
): string[] {
  const blockers: string[] = [];

  if (state.batteryId !== null && state.batteryStepSequence !== null) {
    const battery = getAuditBatteryById(state.batteryId);
    if (battery === null) {
      blockers.push("не удалось определить маршрут батареи");
      return blockers;
    }
    const totalSteps = getBatteryTotalStepCount(battery);
    if (state.batterySequenceUnlockedThrough <= totalSteps) {
      blockers.push(
        `маршрут не завершён (шаг ${String(state.batterySequenceUnlockedThrough)} из ${String(totalSteps)})`
      );
    }
    for (const block of battery.blocks) {
      for (const stepIndex of block.stepIndexes) {
        if (stepIndex === BATTERY_PROF_SB_STEP_MARKER) {
          continue;
        }
        if (!auditStepHasAnyAnswer(state.answers[stepIndex])) {
          const step = getAuditStepByIndex(stepIndex);
          const label = step?.slug ?? `№${String(stepIndex)}`;
          blockers.push(`нет ответов на шаге ${label}`);
        }
      }
    }
    if (isBatteryWithProfSbId(state.batteryId)) {
      if (state.step4Data === undefined || !isStep4Complete(state.step4Data)) {
        blockers.push("анкета ПРОФ СБ заполнена не полностью");
      }
    }
    return blockers;
  }

  const answeredSteps = Object.keys(state.answers).length;
  if (answeredSteps === 0) {
    blockers.push("ответы теста не найдены");
    return blockers;
  }
  if (answeredSteps < AUDIT_TOTAL_STEPS) {
    blockers.push(
      `заполнено шагов ${String(answeredSteps)} из ${String(AUDIT_TOTAL_STEPS)}`
    );
  }
  for (let stepIndex = 1; stepIndex <= AUDIT_TOTAL_STEPS; stepIndex += 1) {
    if (!auditStepHasAnyAnswer(state.answers[stepIndex])) {
      const step = getAuditStepByIndex(stepIndex);
      const label = step?.slug ?? `№${String(stepIndex)}`;
      blockers.push(`нет ответов на шаге ${label}`);
    }
  }
  return blockers;
}
