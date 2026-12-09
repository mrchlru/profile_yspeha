import { readFileSync } from "fs";
import path from "path";
import { z } from "zod";

import type { ConstructConsistencyMatrix } from "@/lib/employeeAssessmentReport/constructs/buildConstructConsistencyMatrix";
import type { EmployeeAssessmentAiReportV1 } from "@/lib/employeeAssessmentReport/types/aiReportTypes";
import type { RiskRuleFlag } from "@/lib/employeeAssessmentReport/rules/ruleEngineTypes";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

export type ValidateAiReportContext = {
  scorecards: ReadonlyArray<ScoreCard>;
  rule_flags: ReadonlyArray<RiskRuleFlag>;
  missing_methods: ReadonlyArray<string>;
  construct_matrix: ConstructConsistencyMatrix;
  report_audience: "hr_full" | "manager_brief" | "employee_feedback";
};

export type ValidateAiReportResult =
  | { ok: true }
  | { ok: false; errors: string[]; blocking: boolean };

const confidenceSchema = z.enum(["high", "medium", "low"]);
const constructIdSchema = z.enum([
  "burnout",
  "motivation",
  "responsibility",
  "stress",
  "communication",
  "leadership",
  "decisions_risk",
  "learning",
]);

const aiReportSchema = z
  .object({
    constructs: z
      .array(
        z.object({
          construct_id: constructIdSchema,
          verdict: z.string().min(10).max(600),
          level: z.enum(["very_low", "low", "medium", "high", "very_high"]),
          sources: z.array(z.string()).min(1),
          divergence: z.enum(["none", "explained"]),
          explanation: z.string().optional(),
          confidence: confidenceSchema,
        })
      )
      .min(1),
    summary: z.object({
      verdict: z.string().min(40).max(2500),
      recommendation: z.enum(["recommended", "conditional", "not_recommended"]),
      recommendation_conditions: z.array(z.string()),
      top_strengths: z.array(z.object({ text: z.string(), evidence: z.array(z.string()) })),
      top_risks: z.array(z.object({ risk_id: z.string(), text: z.string() })),
      axes: z.array(
        z.object({
          axis: z.string(),
          comment: z.string(),
          evidence: z.array(z.string()),
        })
      ),
    }),
    method_sections: z.array(
      z.object({
        method_id: z.string(),
        interpretation: z.string().min(20).max(4000),
        work_predictions: z.array(z.string()).min(1),
        confidence: confidenceSchema,
        evidence: z.array(z.string()).min(1),
      })
    ),
    portrait: z.object({
      who: z.string().min(10).max(4000),
      drivers: z.string(),
      work_style: z.string(),
      communication_conflict: z.string(),
      under_pressure: z.string(),
      money_rules_control: z.string(),
      learning_growth: z.string(),
      leadership: z.string(),
      thrives_in: z.string(),
      fails_in: z.string(),
      evidence: z.array(z.string()).min(1),
    }),
    archetype_comment: z.array(z.object({ id: z.string(), explanation: z.string() })),
    risks: z.array(
      z.object({
        risk_id: z.string(),
        level: z.enum(["low", "medium", "high", "not_assessed"]),
        level_adjustment: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
        adjustment_reason: z.string().optional(),
        manifestation: z.string(),
        how_to_verify: z.string(),
        mitigation: z.string(),
        evidence: z.array(z.string()).min(1),
      })
    ),
    contradictions: z.array(
      z.object({
        between: z.array(z.string()),
        explanation: z.string(),
        interview_question: z.string(),
      })
    ),
    manager_recommendations: z.object({
      motivate: z.array(z.string()),
      do_not_use: z.array(z.string()),
      control: z.array(z.string()),
      avoid: z.array(z.string()),
      plan_90_days: z.array(
        z.object({
          day: z.union([z.literal(30), z.literal(60), z.literal(90)]),
          checkpoint: z.string(),
          success_criteria: z.string(),
        })
      ),
    }),
    interview_questions: z.array(
      z.object({
        question: z.string(),
        checks: z.string(),
        red_flag_answer: z.string(),
      })
    ),
    dynamics_comment: z.string().nullable(),
    data_limitations: z.array(z.string()),
  })
  .passthrough();

/**
 * Полный кодовый валидатор отчёта (ТЗ §10, этап 5).
 */
export function validateAiReport(
  report: EmployeeAssessmentAiReportV1,
  ctx: ValidateAiReportContext
): ValidateAiReportResult {
  const errors: string[] = [];

  const parsed = aiReportSchema.safeParse(report);
  if (!parsed.success) {
    return {
      ok: false,
      blocking: true,
      errors: parsed.error.issues.map((i) => `schema.${i.path.join(".")}: ${i.message}`),
    };
  }

  const evidenceIds = _collectScorecardEvidenceIds(ctx.scorecards);
  const ruleIds = new Set(ctx.rule_flags.map((r) => r.rule_id));
  const okMethodIds = new Set(
    ctx.scorecards.filter((c) => c.status === "ok").map((c) => c.method_id)
  );

  _validateEvidenceReferences(report, evidenceIds, errors);
  _validateMethodsCoverage(report, okMethodIds, ctx.missing_methods, errors);
  _validateRisks(report, ruleIds, ctx.rule_flags, errors);
  _validateConstructExplained(report, ctx.construct_matrix, errors);
  _validateForbiddenTerms(report, ctx.report_audience, errors);
  _validateScoreNumbersPresent(report, ctx.scorecards, errors);

  return {
    ok: errors.length === 0,
    blocking: errors.length > 0,
    errors,
  };
}

/** Обратная совместимость с этапом 4. */
export function validateEmployeeAssessmentAiReportShape(
  value: unknown
): { ok: true } | { ok: false; errors: string[] } {
  const parsed = aiReportSchema.safeParse(value);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
    };
  }
  return { ok: true };
}

function _collectScorecardEvidenceIds(scorecards: ReadonlyArray<ScoreCard>): Set<string> {
  const ids = new Set<string>();
  for (const card of scorecards) {
    for (const scale of card.scales) {
      ids.add(scale.evidence_id);
    }
  }
  return ids;
}

function _validateEvidenceReferences(
  report: EmployeeAssessmentAiReportV1,
  evidenceIds: Set<string>,
  errors: string[]
): void {
  const check = (field: string, list: ReadonlyArray<string>): void => {
    for (const id of list) {
      if (!evidenceIds.has(id)) {
        errors.push(`evidence.unknown:${field}:${id}`);
      }
    }
  };

  for (const c of report.constructs) {
    check("constructs.sources", c.sources);
  }
  for (const s of report.summary.top_strengths) {
    check("summary.top_strengths", s.evidence);
  }
  for (const m of report.method_sections) {
    check("method_sections", m.evidence);
  }
  check("portrait", report.portrait.evidence);
  for (const r of report.risks) {
    check("risks", r.evidence);
  }
}

function _validateMethodsCoverage(
  report: EmployeeAssessmentAiReportV1,
  okMethodIds: Set<string>,
  missing: ReadonlyArray<string>,
  errors: string[]
): void {
  const sectionIds = new Set(report.method_sections.map((m) => m.method_id));
  for (const methodId of okMethodIds) {
    if (!sectionIds.has(methodId)) {
      errors.push(`method_sections.missing:${methodId}`);
    }
  }
  for (const methodId of sectionIds) {
    if (missing.includes(methodId)) {
      errors.push(`method_sections.forbidden_missing:${methodId}`);
    }
  }
}

function _validateRisks(
  report: EmployeeAssessmentAiReportV1,
  ruleIds: Set<string>,
  ruleFlags: ReadonlyArray<RiskRuleFlag>,
  errors: string[]
): void {
  const levelRank = { low: 0, medium: 1, high: 2, not_assessed: -1 };
  for (const risk of report.risks) {
    if (!ruleIds.has(risk.risk_id)) {
      errors.push(`risks.unknown_rule:${risk.risk_id}`);
      continue;
    }
    const base = ruleFlags.find((r) => r.rule_id === risk.risk_id);
    if (!base || base.level === "not_assessed") {
      continue;
    }
    const baseRank = levelRank[base.level];
    const actualRank = levelRank[risk.level];
    const adjusted = baseRank + risk.level_adjustment;
    if (actualRank !== adjusted) {
      errors.push(`risks.level_mismatch:${risk.risk_id}`);
    }
    if (risk.level_adjustment !== 0 && !risk.adjustment_reason?.trim()) {
      errors.push(`risks.adjustment_reason_missing:${risk.risk_id}`);
    }
  }
}

function _validateConstructExplained(
  report: EmployeeAssessmentAiReportV1,
  matrix: ConstructConsistencyMatrix,
  errors: string[]
): void {
  const byConstruct = new Map(report.constructs.map((c) => [c.construct_id, c]));
  for (const row of matrix.rows) {
    if (!row.has_divergence) {
      continue;
    }
    const verdict = byConstruct.get(row.construct_id);
    if (!verdict) {
      errors.push(`constructs.missing_for_divergence:${row.construct_id}`);
      continue;
    }
    if (verdict.divergence !== "explained" || !verdict.explanation?.trim()) {
      errors.push(`constructs.unexplained_divergence:${row.construct_id}`);
    }
  }
}

type ForbiddenTermsConfig = {
  diagnosis_patterns: string[];
  misconduct_assertions: string[];
  demographics: string[];
  hr_second_person: string[];
};

function _loadForbiddenTerms(): ForbiddenTermsConfig {
  const filePath = path.join(
    process.cwd(),
    "src/lib/employeeAssessmentReport/rules/forbidden-terms.json"
  );
  return JSON.parse(readFileSync(filePath, "utf8")) as ForbiddenTermsConfig;
}

function _validateForbiddenTerms(
  report: EmployeeAssessmentAiReportV1,
  audience: ValidateAiReportContext["report_audience"],
  errors: string[]
): void {
  const cfg = _loadForbiddenTerms();
  const blob = JSON.stringify(report).toLowerCase();

  for (const pattern of cfg.diagnosis_patterns) {
    if (blob.includes(pattern.toLowerCase())) {
      errors.push(`forbidden.diagnosis:${pattern}`);
    }
  }
  for (const pattern of cfg.misconduct_assertions) {
    if (blob.includes(pattern.toLowerCase())) {
      errors.push(`forbidden.misconduct:${pattern}`);
    }
  }
  for (const pattern of cfg.demographics) {
    if (blob.includes(pattern.toLowerCase())) {
      errors.push(`forbidden.demographic:${pattern}`);
    }
  }

  if (audience !== "employee_feedback") {
    for (const pattern of cfg.hr_second_person) {
      const re = new RegExp(pattern, "iu");
      if (re.test(blob)) {
        errors.push(`forbidden.second_person:${pattern}`);
      }
    }
  }
}

function _validateScoreNumbersPresent(
  report: EmployeeAssessmentAiReportV1,
  scorecards: ReadonlyArray<ScoreCard>,
  errors: string[]
): void {
  const hasNumber = scorecards.some((c) =>
    c.scales.some((s) => String(s.raw).length > 0)
  );
  if (!hasNumber) {
    return;
  }
  const textBlob = [
    report.summary.verdict,
    ...report.method_sections.map((m) => m.interpretation),
  ].join(" ");
  if (!/\d/.test(textBlob)) {
    errors.push("template.no_score_number_in_summary");
  }
}