/**
 * Сценарий 7: эталонный ответ модели проходит валидатор и покрывает partial.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { buildPositionReportContext } from "../src/lib/employeeAssessmentReport/fit/buildPositionReportContext";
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
const payload = JSON.parse(
  readFileSync(path.join(dir, "report_ai_reference.json"), "utf8")
) as unknown;

const fit = computePositionFitScore({ profile, scorecards, rule_flags: [] });
const context = buildPositionReportContext({
  profile: {
    ...profile,
    duty_groups: [{ id: "d_ops", title: "Операционное управление", items: ["Контроль смен"] }],
    requirements: profile.requirements.map((row) => ({
      ...row,
      duty_refs: row.id === "r_org" ? ["d_ops"] : [],
    })),
    stop_factors: [],
    goal: profile.description,
  },
  fit,
  scorecards,
});

const checked = validatePositionReportAi({ context, payload });
assert.equal(checked.ok, true, checked.ok ? "" : JSON.stringify(checked.issues));

const partialIds = context.requirements
  .filter((row) => row.status === "частично" || row.status === "не выполнено")
  .map((row) => row.id);
assert.ok(partialIds.length >= 1);
if (checked.ok) {
  for (const reqId of partialIds) {
    assert.ok(
      checked.data.flaws.some((flaw) => flaw.requirement_ids.includes(reqId)),
      `partial ${reqId} покрыт flaws`
    );
  }
}

console.log("testPositionFitReportAiReference: OK");
