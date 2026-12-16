/**
 * Сценарий 6: эталонные ScoreCard и профиль управляющего v2.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { computePositionFitScore } from "../src/lib/employeeAssessmentReport/fit/computePositionFitScore";
import type { PositionProfileV1 } from "../src/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import type { ScoreCard } from "../src/lib/employeeAssessmentReport/types/scoreCardTypes";

const FIXTURE_DIR = path.join(process.cwd(), "test-fixtures/position-fit");

const scorecards = JSON.parse(
  readFileSync(path.join(FIXTURE_DIR, "scorecards_reference.json"), "utf8")
) as ScoreCard[];

const profile = JSON.parse(
  readFileSync(path.join(FIXTURE_DIR, "profile_manager_reference_v2.json"), "utf8")
) as PositionProfileV1;

assert.equal(profile.requirements.length, 15, "в профиле 15 требований");

const fit = computePositionFitScore({
  profile,
  scorecards,
  rule_flags: [],
});

assert.equal(fit.fit_percent, 72);
assert.equal(fit.verdict, "fits_with_conditions");
assert.equal(fit.final, false);
assert.ok(
  fit.unknown_weight_share >= 0.15 && fit.unknown_weight_share <= 0.18,
  `unknown_weight_share=${String(fit.unknown_weight_share)}`
);

const partialCount = fit.requirements.filter((r) => r.status === "partial").length;
assert.ok(partialCount >= 3, "есть частичные требования");

console.log("testPositionFitScoreReference: OK");