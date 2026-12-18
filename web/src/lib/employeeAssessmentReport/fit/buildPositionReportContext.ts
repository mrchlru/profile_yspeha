import type {
  PositionFitScoreResult,
  PositionProfileV2,
  PositionRequirementV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";
import { isPositionFitReferenceOnlyEvidence } from "@/lib/employeeAssessmentReport/fit/positionFitReferenceOnlyEvidence";
import { qualityReportLabel } from "@/lib/employeeAssessmentReport/qualityDictionary";
import { toReportCategoryTitle } from "@/lib/positionProfiles/positionCategoryCodes";

export type PositionReportContext = {
  position: {
    title: string;
    goal: string;
    duty_groups: PositionProfileV2["duty_groups"];
  };
  fit: {
    percent: number | null;
    verdict: string;
    final: boolean;
    unknown_share: number;
    stop_factors_triggered: ReadonlyArray<string>;
  };
  requirements: ReadonlyArray<{
    id: string;
    quality: string;
    type: string;
    weight: number;
    norm: string;
    result: string;
    status: string;
    duty_refs: ReadonlyArray<string>;
    data_warning: string | null;
  }>;
  other_indicators: ReadonlyArray<{
    quality: string;
    value: string;
    level: string;
    norm: string | null;
  }>;
  motivation: {
    leading: string | null;
    second: string | null;
    fit: string;
  } | null;
  missing: ReadonlyArray<{
    requirement_id: string;
    quality: string;
    type: string;
    recommendation: string | null;
  }>;
  data_quality: ReadonlyArray<string>;
};

const VERDICT_LABEL: Record<string, string> = {
  fits: "подходит",
  fits_with_conditions: "подходит с условиями",
  does_not_fit: "не подходит",
  insufficient_data: "мало данных",
};

const STATUS_LABEL: Record<string, string> = {
  met: "выполнено",
  partial: "частично",
  not_met: "не выполнено",
  unknown: "нет данных",
};

/**
 * Контекст для `position_report_e` без method_id, evidence_id и ФИО (ТЗ 5.1).
 */
export function buildPositionReportContext(input: {
  profile: PositionProfileV2;
  fit: PositionFitScoreResult;
  scorecards: ReadonlyArray<ScoreCard>;
}): PositionReportContext {
  const requirementById = new Map(input.profile.requirements.map((r) => [r.id, r]));
  const usedEvidence = new Set(
    input.profile.requirements
      .map((r) => r.evidence)
      .filter((id): id is string => Boolean(id))
  );

  const requirements = input.fit.requirements
    .filter((row) => !row.reference_only && !row.evidence.some((id) => isPositionFitReferenceOnlyEvidence(id)))
    .map((row) => {
    const def = requirementById.get(row.requirement_id);
    const typeCode = def?.type ?? "desired";
    return {
      id: row.requirement_id,
      quality: qualityReportLabel(def?.evidence ?? "", row.label),
      type: typeCode === "must" ? "обязательное" : "желательное",
      weight: row.weight,
      norm: _formatNorm(def),
      result: row.comment,
      status: STATUS_LABEL[row.status] ?? row.status,
      duty_refs: def?.duty_refs ?? [],
      data_warning: row.data_warning ?? null,
    };
  });

  const otherIndicators: Array<{
    quality: string;
    value: string;
    level: string;
    norm: string | null;
  }> = [];
  for (const card of input.scorecards) {
    for (const scale of card.scales) {
      if (usedEvidence.has(scale.evidence_id) || isPositionFitReferenceOnlyEvidence(scale.evidence_id)) {
        continue;
      }
      otherIndicators.push({
        quality: qualityReportLabel(scale.evidence_id, scale.name),
        value: String(scale.raw),
        level: scale.level_label,
        norm: scale.norm_band,
      });
    }
  }

  const missing = input.fit.requirements
    .filter((row) => row.status === "unknown")
    .map((row) => {
      const def = requirementById.get(row.requirement_id);
      const typeCode = def?.type ?? "desired";
      return {
        requirement_id: row.requirement_id,
        quality: qualityReportLabel(def?.evidence ?? "", row.label),
        type: typeCode === "must" ? "обязательное" : "желательное",
        recommendation: def?.recommendation ?? null,
      };
    });

  const data_quality = input.fit.requirements
    .map((row) => row.data_warning)
    .filter((line): line is string => Boolean(line));

  const motivationFit = input.fit.motivation_fit;
  const motivation =
    motivationFit === undefined
      ? null
      : {
          leading: motivationFit.leading
            ? toReportCategoryTitle("gerchikov.primary", motivationFit.leading)
            : null,
          second: motivationFit.secondary
            ? toReportCategoryTitle("gerchikov.primary", motivationFit.secondary)
            : null,
          fit: motivationFit.leading_bucket,
        };

  return {
    position: {
      title: input.profile.title,
      goal: input.profile.goal,
      duty_groups: input.profile.duty_groups,
    },
    fit: {
      percent: input.fit.fit_percent,
      verdict: VERDICT_LABEL[input.fit.verdict] ?? input.fit.verdict,
      final: input.fit.final,
      unknown_share: input.fit.unknown_weight_share,
      stop_factors_triggered: input.fit.stop_factors_triggered,
    },
    requirements,
    other_indicators: otherIndicators,
    motivation,
    missing,
    data_quality,
  };
}

function _formatNorm(def: PositionRequirementV2 | undefined): string {
  if (!def?.evidence) {
    return "нет измерения";
  }
  if (def.op === "raw_gte" && typeof def.value === "number") {
    return `не ниже ${String(def.value)}`;
  }
  if (def.op === "raw_lte" && typeof def.value === "number") {
    return `не выше ${String(def.value)}`;
  }
  if (def.op === "level_gte" && typeof def.value === "string") {
    return `не ниже уровня «${def.value}»`;
  }
  if (def.op === "level_lte" && typeof def.value === "string") {
    return `не выше уровня «${def.value}»`;
  }
  if ((def.op === "in" || def.op === "not_in") && Array.isArray(def.value)) {
    const evidence = def.evidence ?? "";
    return def.value
      .map((part) => toReportCategoryTitle(evidence, String(part)))
      .join(", ");
  }
  return String(def.value ?? "—");
}