/**
 * Сценарий 10: синтетические профили «всё выполнено» и «обязательное не выполнено».
 */
import assert from "node:assert/strict";

import { buildPositionReportContext } from "../src/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import { buildPositionFitReportFallback } from "../src/lib/employeeAssessmentReport/fit/buildPositionFitReportFallback";
import { computePositionFitScore } from "../src/lib/employeeAssessmentReport/fit/computePositionFitScore";
import type { PositionProfileV1 } from "../src/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import type { ScoreCard } from "../src/lib/employeeAssessmentReport/types/scoreCardTypes";

const baseProfile: PositionProfileV1 = {
  id: "syn_test",
  version: 1,
  title: "Синтетическая должность",
  description: "Сценарий 10",
  key_tasks: [],
  stop_factors: [],
  requirements: [
    {
      id: "r_iq",
      label: "Интеллект",
      evidence: "cfit.iq",
      op: "level_gte",
      value: "medium",
      type: "must",
      weight: 3,
    },
    {
      id: "r_goal",
      label: "Целеустремлённость",
      evidence: "goal.sum",
      op: "level_gte",
      value: "medium",
      type: "desired",
      weight: 2,
    },
  ],
};

function cfitCard(iqLevel: "low" | "medium" | "high"): ScoreCard {
  return {
    method_id: "cfit",
    method_name: "CFIT",
    session_id: "syn",
    completed_at: new Date().toISOString(),
    status: "ok",
    answered: 1,
    expected: 1,
    category: null,
    quality_flags: [],
    scales: [
      {
        scale_id: "iq",
        name: "IQ",
        raw: iqLevel === "high" ? 115 : iqLevel === "medium" ? 95 : 78,
        level: iqLevel,
        level_label: iqLevel,
        norm_band: null,
        direction: "higher_is_better",
        evidence_id: "cfit.iq",
      },
    ],
  };
}

function goalCard(level: "low" | "medium" | "high"): ScoreCard {
  return {
    method_id: "goal_pursuit",
    method_name: "Цели",
    session_id: "syn",
    completed_at: new Date().toISOString(),
    status: "ok",
    answered: 1,
    expected: 1,
    category: null,
    quality_flags: [],
    scales: [
      {
        scale_id: "sum",
        name: "Сумма",
        raw: level === "high" ? 28 : level === "medium" ? 20 : 14,
        level,
        level_label: level,
        norm_band: null,
        direction: "higher_is_better",
        evidence_id: "goal.sum",
      },
    ],
  };
}

const perfectCards = [cfitCard("high"), goalCard("high")];
const perfectFit = computePositionFitScore({
  profile: baseProfile,
  scorecards: perfectCards,
  rule_flags: [],
});
assert.equal(perfectFit.verdict, "fits");
assert.equal(perfectFit.final, true);
const perfectContext = buildPositionReportContext({
  profile: {
    ...baseProfile,
    goal: baseProfile.description,
    duty_groups: [],
    requirements: baseProfile.requirements.map((row) => ({ ...row, duty_refs: [] })),
    stop_factors: [],
  },
  fit: perfectFit,
  scorecards: perfectCards,
});
const perfectFallback = buildPositionFitReportFallback(perfectContext);
assert.equal(perfectFallback.flaws.length, 0);
assert.match(perfectFallback.summary, /не выявлено/i);
assert.equal(perfectFallback.conditions.length, 0);

const strictMustProfile: PositionProfileV1 = {
  ...baseProfile,
  requirements: [
    {
      ...baseProfile.requirements[0],
      op: "level_gte",
      value: "very_high",
    },
    baseProfile.requirements[1],
  ],
};

const failCards = [cfitCard("low"), goalCard("high")];
const failFit = computePositionFitScore({
  profile: strictMustProfile,
  scorecards: failCards,
  rule_flags: [],
});
assert.equal(failFit.verdict, "does_not_fit");
assert.ok(
  failFit.requirements.some((row) => row.requirement_id === "r_iq" && row.status === "not_met")
);
const failContext = buildPositionReportContext({
  profile: {
    ...strictMustProfile,
    goal: strictMustProfile.description,
    duty_groups: [],
    requirements: strictMustProfile.requirements.map((row) => ({ ...row, duty_refs: [] })),
    stop_factors: [],
  },
  fit: failFit,
  scorecards: failCards,
});
const failFallback = buildPositionFitReportFallback(failContext);
assert.ok(failFallback.flaws.length >= 1);
assert.match(failFallback.verdict_note, /не подходит/i);

/** Обязательное провалено + много unknown — всё равно окончательный «не подходит». */
const mixedProfile: PositionProfileV1 = {
  ...baseProfile,
  requirements: [
    {
      ...baseProfile.requirements[0],
      op: "level_gte",
      value: "very_high",
      weight: 3,
    },
    baseProfile.requirements[1],
    {
      id: "r_adapt",
      label: "Гибкость",
      evidence: "adapt.flex",
      op: "level_gte",
      value: "medium",
      type: "desired",
      weight: 5,
    },
  ],
};
const mixedFit = computePositionFitScore({
  profile: mixedProfile,
  scorecards: failCards,
  rule_flags: [],
});
assert.equal(mixedFit.verdict, "does_not_fit");
assert.equal(mixedFit.final, true);
assert.ok(mixedFit.unknown_weight_share > 0.3);

console.log("testPositionFitVerdictSynthetic: OK");
