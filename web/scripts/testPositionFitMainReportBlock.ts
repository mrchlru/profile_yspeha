import assert from "node:assert/strict";

import { buildPositionFitMainReportBlock } from "../src/lib/employeeAssessmentReport/fit/buildPositionFitMainReportBlock";
import type {
  PositionFitScoreResult,
  PositionProfileV2,
} from "../src/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";

const profile: PositionProfileV2 = {
  id: "sales",
  version: 1,
  title: "Менеджер по продажам 2",
  goal: "Продажи",
  duty_groups: [],
  requirements: [
    {
      id: "r_iq",
      label: "Интеллект",
      evidence: "cfit.iq",
      op: "raw_gte",
      value: 111,
      type: "must",
      weight: 3,
    },
    {
      id: "r_bio",
      label: "Биографическая оценка: общая",
      evidence: "profsb.total",
      op: "raw_gte",
      value: 51,
      type: "desired",
      weight: 2,
    },
  ],
  stop_factors: [
    {
      id: "s_mot",
      label: "Недопустимый тип трудовой мотивации",
      evidence: "gerchikov.primary",
      op: "in",
      value: ["IN"],
    },
  ],
};

const fit: PositionFitScoreResult = {
  profile_id: "sales",
  profile_version: 1,
  profile_title: "Менеджер по продажам 2",
  fit_percent: 41,
  unknown_weight_share: 0.1,
  verdict: "does_not_fit",
  final: true,
  stop_factors_triggered: ["s_mot"],
  requirements: [
    {
      requirement_id: "r_iq",
      label: "Интеллект",
      status: "not_met",
      comment: "не ниже 111: фактически 54",
      evidence: ["cfit.iq"],
      weight: 3,
    },
    {
      requirement_id: "r_bio",
      label: "Биографическая оценка: общая",
      status: "not_met",
      comment: "не ниже 51: фактически 36.65",
      evidence: ["profsb.total"],
      weight: 2,
    },
  ],
};

const block = buildPositionFitMainReportBlock({ fit, profile });
assert.equal(block.percentLabel, "41%");
assert.equal(block.verdictLabel, "Не подходит");
assert.deepEqual(block.failedMustLabels, ["Интеллект"]);
assert.deepEqual(block.triggeredStopFactorLabels, [
  "Недопустимый тип трудовой мотивации",
]);
assert.equal(block.requirementRows[1]?.result.includes("36.65"), true);
console.log("testPositionFitMainReportBlock: ok");
