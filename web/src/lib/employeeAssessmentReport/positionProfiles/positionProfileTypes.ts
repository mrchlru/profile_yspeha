import type { ScoreLevel } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

export type PositionRequirementType = "must" | "desired";

export type PositionRequirementOperator = "level_gte" | "level_lte" | "eq";

export type PositionRequirement = {
  id: string;
  label: string;
  evidence: string;
  op: PositionRequirementOperator;
  value: string | ScoreLevel;
  type: PositionRequirementType;
  weight: number;
};

export type PositionStopFactor = {
  id: string;
  label: string;
  risk_id: string;
  level_gte: "medium" | "high";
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

export type PositionFitRequirementStatus = "met" | "partial" | "not_met" | "unknown";

export type PositionFitRequirementResult = {
  requirement_id: string;
  label: string;
  status: PositionFitRequirementStatus;
  comment: string;
  evidence: ReadonlyArray<string>;
  weight: number;
};

export type PositionFitVerdict =
  | "fits"
  | "fits_with_conditions"
  | "does_not_fit"
  | "insufficient_data";

export type PositionFitScoreResult = {
  profile_id: string;
  profile_version: number;
  profile_title: string;
  fit_percent: number | null;
  unknown_weight_share: number;
  verdict: PositionFitVerdict;
  stop_factors_triggered: ReadonlyArray<string>;
  requirements: ReadonlyArray<PositionFitRequirementResult>;
};