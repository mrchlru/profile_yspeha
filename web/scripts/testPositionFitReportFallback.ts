import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { buildPositionReportContext } from "../src/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import { buildPositionFitReportFallback } from "../src/lib/employeeAssessmentReport/fit/buildPositionFitReportFallback";
import { computePositionFitScore } from "../src/lib/employeeAssessmentReport/fit/computePositionFitScore";
import { validatePositionReportAi } from "../src/lib/employeeAssessmentReport/fit/validatePositionReportAi";
import type { PositionProfileV1 } from "../src/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import type { ScoreCard } from "../src/lib/employeeAssessmentReport/types/scoreCardTypes";

const dir = path.join(process.cwd(), "test-fixtures/position-fit");
const scorecards = JSON.parse(
  readFileSync(path.join(dir, "scorecards_reference.json"), "utf8")
) as ScoreCard[];
const profile = JSON.parse(
  readFileSync(path.join(dir, "profile_manager_reference_v2.json"), "utf8")
) as PositionProfileV1;

const fit = computePositionFitScore({ profile, scorecards, rule_flags: [] });
const context = buildPositionReportContext({
  profile: {
    ...profile,
    duty_groups: [{ id: "d_ops", title: "Операционное управление", items: ["Контроль смен"] }],
    requirements: profile.requirements.map((row) => ({
      ...row,
      evidence: row.evidence,
      duty_refs: row.id === "r_org" ? ["d_ops"] : [],
    })),
    stop_factors: [],
    goal: profile.description,
  },
  fit,
  scorecards,
});

const fallback = buildPositionFitReportFallback(context);
const validated = validatePositionReportAi({ context, payload: fallback });
assert.equal(validated.ok, true);

console.log("testPositionFitReportFallback: OK");