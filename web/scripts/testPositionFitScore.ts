import assert from "node:assert/strict";

import { computePositionFitScore } from "../src/lib/employeeAssessmentReport/fit/computePositionFitScore";
import type { PositionProfileV1 } from "../src/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import type { ScoreCard } from "../src/lib/employeeAssessmentReport/types/scoreCardTypes";

const profile: PositionProfileV1 = {
  id: "demo_manager",
  version: 1,
  title: "Демо",
  description: "Тест",
  key_tasks: [],
  requirements: [
    {
      id: "org",
      label: "Организаторские",
      evidence: "kos.organization",
      op: "level_gte",
      value: "high",
      type: "must",
      weight: 3,
    },
    {
      id: "comm",
      label: "Коммуникация",
      evidence: "kos.communication",
      op: "level_gte",
      value: "medium",
      type: "must",
      weight: 2,
    },
  ],
  stop_factors: [],
};

const scorecards: ScoreCard[] = [
  {
    method_id: "kos_communicative_organizational",
    method_name: "КОС",
    session_id: "s1",
    completed_at: "2026-01-01",
    status: "ok",
    answered: 40,
    expected: 40,
    scales: [
      {
        scale_id: "organization",
        name: "Орг",
        raw: 4,
        level: "high",
        level_label: "высокое",
        norm_band: null,
        direction: "higher_is_better",
        evidence_id: "kos.organization",
      },
      {
        scale_id: "communication",
        name: "Комм",
        raw: 3,
        level: "medium",
        level_label: "среднее",
        norm_band: null,
        direction: "higher_is_better",
        evidence_id: "kos.communication",
      },
    ],
    category: null,
    quality_flags: [],
  },
];

const fit = computePositionFitScore({
  profile,
  scorecards,
  rule_flags: [],
});

assert.equal(fit.verdict, "fits");
assert.ok(fit.fit_percent !== null && fit.fit_percent >= 75);

console.log("testPositionFitScore: OK");