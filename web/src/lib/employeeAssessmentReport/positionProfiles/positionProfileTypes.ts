import type { ScoreLevel } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

export type PositionRequirementType = "must" | "desired";

export type PositionRequirementOperator =
  | "level_gte"
  | "level_lte"
  | "eq"
  | "raw_gte"
  | "raw_lte"
  | "in"
  | "not_in";

export type PositionRequirement = {
  id: string;
  label: string;
  evidence: string;
  op: PositionRequirementOperator;
  value: string | ScoreLevel | number | ReadonlyArray<string>;
  type: PositionRequirementType;
  weight: number;
};

export type PositionStopFactor = {
  id: string;
  label: string;
  risk_id: string;
  level_gte: "medium" | "high";
  /** Порог по сырому баллу (стоп-факторы профиля v2). */
  raw_threshold?: number;
  /** Недопустимые категории: срабатывает, если ведущая категория входит в список. */
  forbidden_categories?: ReadonlyArray<string>;
};

export type PositionProfileV1 = {
  id: string;
  version: number;
  title: string;
  description: string;
  key_tasks: ReadonlyArray<string>;
  requirements: ReadonlyArray<PositionRequirement>;
  stop_factors: ReadonlyArray<PositionStopFactor>;
  motivation_fit?: {
    preferred: ReadonlyArray<string>;
    acceptable: ReadonlyArray<string>;
    undesired: ReadonlyArray<string>;
  };
};

export type PositionDutyGroup = {
  id: string;
  title: string;
  items: ReadonlyArray<string>;
};

export type PositionRequirementV2 = {
  id: string;
  label: string;
  evidence: string | null;
  op?: PositionRequirementOperator | "raw_gte" | "raw_lte" | "in" | "not_in" | "gte";
  value?: string | ScoreLevel | number | ReadonlyArray<string>;
  type: PositionRequirementType;
  weight: number;
  duty_refs?: ReadonlyArray<string>;
  rationale?: string;
  recommendation?: string;
};

export type PositionStopFactorV2 = {
  id: string;
  label: string;
  evidence: string;
  op: "gte" | "lte" | "eq" | "in" | "not_in";
  value: number | string | ReadonlyArray<string>;
};

export type PositionProfileFormBlock = {
  age?: string;
  sex?: string;
  marital_status?: string;
  education?: string;
  experience?: string;
  subsystem?: string;
  manager?: string;
  subordinates?: string;
  interactions?: string;
  work_character?: string;
  competencies?: string;
  profsb_experience_note?: string;
  profsb_environment_note?: string;
  profsb_education_note?: string;
};

export type PositionProfileV2 = {
  id: string;
  version: number;
  title: string;
  goal: string;
  duty_groups: ReadonlyArray<PositionDutyGroup>;
  requirements: ReadonlyArray<PositionRequirementV2>;
  stop_factors: ReadonlyArray<PositionStopFactorV2>;
  motivation_fit?: {
    preferred: ReadonlyArray<string>;
    acceptable: ReadonlyArray<string>;
    undesired: ReadonlyArray<string>;
  };
  form?: PositionProfileFormBlock;
};

export type PositionFitRequirementStatus = "met" | "partial" | "not_met" | "unknown";

export type PositionFitRequirementResult = {
  requirement_id: string;
  label: string;
  status: PositionFitRequirementStatus;
  comment: string;
  evidence: ReadonlyArray<string>;
  weight: number;
  /** Предупреждение о качестве данных ScoreCard (на процент не влияет). */
  data_warning?: string;
  /** Справочное требование (ТЗ 0.5.4), не участвует в % и вердикте. */
  reference_only?: boolean;
};

export type PositionFitVerdict =
  | "fits"
  | "fits_with_conditions"
  | "does_not_fit"
  | "insufficient_data";

export type PositionFitMotivationBucket = "preferred" | "acceptable" | "undesired" | "unknown";

export type PositionFitMotivationFitResult = {
  leading: string | null;
  secondary: string | null;
  leading_bucket: PositionFitMotivationBucket;
  secondary_bucket: PositionFitMotivationBucket;
};

export type PositionFitScoreResult = {
  profile_id: string;
  profile_version: number;
  profile_title: string;
  fit_percent: number | null;
  unknown_weight_share: number;
  verdict: PositionFitVerdict;
  /** false — есть обязательное требование без данных (вердикт не окончательный). */
  final: boolean;
  stop_factors_triggered: ReadonlyArray<string>;
  requirements: ReadonlyArray<PositionFitRequirementResult>;
  /** Не входит в процент соответствия (ТЗ этап 4). */
  motivation_fit?: PositionFitMotivationFitResult;
};