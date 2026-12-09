import assert from "node:assert/strict";

import { buildConstructConsistencyMatrix } from "../src/lib/employeeAssessmentReport/constructs/buildConstructConsistencyMatrix";
import type { ScoreCard } from "../src/lib/employeeAssessmentReport/types/scoreCardTypes";

const card: ScoreCard = {
  method_id: "rukavishnikov_burnout",
  method_name: "ПМ",
  session_id: "s1",
  completed_at: "2026-01-01",
  status: "ok",
  answered: 50,
  expected: 50,
  scales: [
    {
      scale_id: "pi",
      name: "ПИ",
      raw: 25,
      level: "high",
      level_label: "высокое",
      norm_band: null,
      direction: "higher_is_worse",
      evidence_id: "rukavishnikov.pi",
    },
    {
      scale_id: "lo",
      name: "ЛО",
      raw: 10,
      level: "low",
      level_label: "низкое",
      norm_band: null,
      direction: "higher_is_worse",
      evidence_id: "rukavishnikov.lo",
    },
  ],
  category: null,
  quality_flags: [],
};

const matrix = buildConstructConsistencyMatrix([card], []);
const burnout = matrix.rows.find((r) => r.construct_id === "burnout");
assert.ok(burnout);
assert.equal(burnout.spread >= 2, true);

console.log("testConstructMatrix: OK");