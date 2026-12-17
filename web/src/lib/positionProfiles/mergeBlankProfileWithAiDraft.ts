import type { PositionProfileV2 } from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { DERIVED_GOAL_PREFIX } from "@/lib/positionProfiles/positionProfileDefaults";
import { positionRequirementKey } from "@/lib/positionProfiles/validatePositionProfileV2";

/** Профиль создан из бланка Excel: пороги в нём задал человек, ИИ их не заменяет. */
export function isPositionProfileBlankFile(fileName: string | null | undefined): boolean {
  return /\.xlsx?$/i.test(fileName ?? "");
}

/**
 * «Пересобрать ИИ» для профиля из бланка: ИИ дополняет цель, обязанности и недостающие требования.
 * Пороги, стоп-факторы, мотивация и заполненные поля бланка остаются из бланка.
 */
export function mergeBlankProfileWithAiDraft(
  blank: PositionProfileV2,
  ai: PositionProfileV2
): PositionProfileV2 {
  const keepDuties = blank.duty_groups.length > 0;
  const dutyGroups = keepDuties ? blank.duty_groups : ai.duty_groups;
  const dutyIds = new Set(dutyGroups.map((group) => group.id));

  const blankKeys = new Set(blank.requirements.map(positionRequirementKey));
  const blankLabels = new Set(blank.requirements.map((req) => req.label.trim().toLowerCase()));
  const usedIds = new Set(blank.requirements.map((req) => req.id));
  const added = ai.requirements
    .filter((req) =>
      req.evidence
        ? !blankKeys.has(positionRequirementKey(req))
        : !blankLabels.has(req.label.trim().toLowerCase())
    )
    .filter((req) => !usedIds.has(req.id))
    .map((req) => ({
      ...req,
      // Идентификаторы групп придумывает ИИ: к группам из бланка они не относятся.
      duty_refs: keepDuties ? [] : (req.duty_refs ?? []).filter((id) => dutyIds.has(id)),
    }));

  const filledForm = Object.fromEntries(
    Object.entries(blank.form ?? {}).filter(([, value]) => Boolean(value))
  );
  const hasOwnGoal = blank.goal.trim() !== "" && !blank.goal.startsWith(DERIVED_GOAL_PREFIX);
  const hasMotivation =
    (blank.motivation_fit?.preferred.length ?? 0) + (blank.motivation_fit?.undesired.length ?? 0) > 0;

  return {
    ...blank,
    goal: hasOwnGoal ? blank.goal : ai.goal,
    duty_groups: dutyGroups,
    requirements: [...blank.requirements, ...added],
    motivation_fit: hasMotivation ? blank.motivation_fit : ai.motivation_fit,
    form: { ...ai.form, ...filledForm },
  };
}
