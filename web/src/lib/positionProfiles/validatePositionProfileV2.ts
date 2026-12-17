import type {
  PositionProfileV2,
  PositionRequirementV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { isKnownPositionEvidenceId } from "@/lib/positionProfiles/positionEvidenceDictionary";

export type PositionProfileValidationIssue = {
  path: string;
  message: string;
};

/**
 * Ключ уникальности требования. «Желательно» и «недопустимо» по одному качеству — разные требования:
 * в бланке это две отдельные строки.
 */
export function positionRequirementKey(req: PositionRequirementV2): string {
  return `${req.evidence ?? ""}|${req.op === "not_in" ? "not_in" : "norm"}`;
}

/**
 * Проверяет профиль перед публикацией (базовые правила ТЗ 2.3–2.4).
 */
export function validatePositionProfileForPublish(
  profile: PositionProfileV2
): ReadonlyArray<PositionProfileValidationIssue> {
  const issues: PositionProfileValidationIssue[] = [];
  const dutyIds = new Set(profile.duty_groups.map((g) => g.id));
  const reqWithEvidence = profile.requirements.filter((r) => r.evidence);

  if (profile.goal.trim().length < 10) {
    issues.push({ path: "goal", message: "Укажите цель должности" });
  }
  if (profile.duty_groups.length === 0) {
    issues.push({ path: "duty_groups", message: "Добавьте группы обязанностей" });
  }
  if (reqWithEvidence.length < 4) {
    issues.push({
      path: "requirements",
      message: "Нужно не менее 4 измеряемых требований",
    });
  }
  const totalWeight = profile.requirements.reduce((s, r) => s + r.weight, 0);
  if (totalWeight < 15) {
    issues.push({
      path: "requirements",
      message: `Сумма весов ${String(totalWeight)} < 15`,
    });
  }

  const evidenceSeen = new Set<string>();
  for (const req of profile.requirements) {
    if (!req.evidence) {
      continue;
    }
    if (!isKnownPositionEvidenceId(req.evidence)) {
      issues.push({
        path: `requirements.${req.id}.evidence`,
        message: `Неизвестное качество: ${req.evidence}`,
      });
    }
    if (evidenceSeen.has(positionRequirementKey(req))) {
      issues.push({
        path: `requirements.${req.id}.evidence`,
        message: `Дубликат evidence: ${req.evidence}`,
      });
    }
    evidenceSeen.add(positionRequirementKey(req));
    if (req.duty_refs) {
      for (const ref of req.duty_refs) {
        if (!dutyIds.has(ref)) {
          issues.push({
            path: `requirements.${req.id}.duty_refs`,
            message: `Нет группы обязанностей ${ref}`,
          });
        }
      }
    }
  }

  return issues;
}