/**
 * Контракт ответа ИИ (вызов A) по ТЗ §7 — `submit_report`.
 * Полная zod-валидация — в этапе 5 ТЗ (validateAiReport).
 */

export type EvidenceId = string;

export type Confidence = "high" | "medium" | "low";

export type ConstructId =
  | "burnout"
  | "motivation"
  | "responsibility"
  | "stress"
  | "communication"
  | "leadership"
  | "decisions_risk"
  | "learning";

export type ConstructVerdict = {
  construct_id: ConstructId;
  verdict: string;
  level: "very_low" | "low" | "medium" | "high" | "very_high";
  sources: ReadonlyArray<EvidenceId>;
  divergence: "none" | "explained";
  explanation_type?:
    | "dynamics"
    | "different_aspect"
    | "response_quality"
    | "context_dependent"
    | "real_ambivalence";
  explanation?: string;
  missed_signal?: string;
  interview_question?: string;
  confidence: Confidence;
};

export type AxisId =
  | "intellect"
  | "motivation"
  | "communication"
  | "leadership"
  | "resilience"
  | "responsibility";

export type EmployeeAssessmentAiReportV1 = {
  constructs: ReadonlyArray<ConstructVerdict>;
  summary: {
    verdict: string;
    axes: ReadonlyArray<{ axis: AxisId; comment: string; evidence: EvidenceId[] }>;
    top_strengths: ReadonlyArray<{ text: string; evidence: EvidenceId[] }>;
    top_risks: ReadonlyArray<{ risk_id: string; text: string }>;
    recommendation: "recommended" | "conditional" | "not_recommended";
    recommendation_conditions: string[];
  };
  method_sections: ReadonlyArray<{
    method_id: string;
    interpretation: string;
    work_predictions: string[];
    links: ReadonlyArray<{
      with: EvidenceId[];
      type: "supports" | "contradicts" | "amplifies" | "offsets";
      note: string;
    }>;
    confidence: Confidence;
    evidence: EvidenceId[];
  }>;
  portrait: {
    who: string;
    drivers: string;
    work_style: string;
    communication_conflict: string;
    under_pressure: string;
    money_rules_control: string;
    learning_growth: string;
    leadership: string;
    thrives_in: string;
    fails_in: string;
    evidence: EvidenceId[];
  };
  archetype_comment: ReadonlyArray<{ id: string; explanation: string; evidence: EvidenceId[] }>;
  risks: ReadonlyArray<{
    risk_id: string;
    level: "low" | "medium" | "high" | "not_assessed";
    level_adjustment: -1 | 0 | 1;
    adjustment_reason?: string;
    manifestation: string;
    how_to_verify: string;
    mitigation: string;
    evidence: EvidenceId[];
  }>;
  contradictions: ReadonlyArray<{
    between: EvidenceId[];
    explanation: string;
    interview_question: string;
  }>;
  manager_recommendations: {
    motivate: string[];
    do_not_use: string[];
    control: string[];
    avoid: string[];
    plan_90_days: ReadonlyArray<{
      day: 30 | 60 | 90;
      checkpoint: string;
      success_criteria: string;
    }>;
  };
  interview_questions: ReadonlyArray<{
    question: string;
    checks: string;
    red_flag_answer: string;
  }>;
  dynamics_comment: string | null;
  data_limitations: string[];
};