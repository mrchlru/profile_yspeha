/**
 * Сценарий 8: двойная неудача валидации → шаблонный отчёт.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { buildPositionReportContext } from "../src/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import { buildPositionFitReportFallback } from "../src/lib/employeeAssessmentReport/fit/buildPositionFitReportFallback";
import { computePositionFitScore } from "../src/lib/employeeAssessmentReport/fit/computePositionFitScore";
import {
  positionFitLlmTestMeta,
  resolvePositionFitReportLlmValidation,
} from "../src/lib/employeeAssessmentReport/fit/resolvePositionFitReportLlmValidation";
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

const valid = buildPositionFitReportFallback(context);
const meta = positionFitLlmTestMeta();
const invalidA = { ...valid, summary: "Возможно, кандидат подойдёт." };
const invalidB = { ...valid, summary: "Кандидат по методике КОС показал средний уровень." };

const outcome = resolvePositionFitReportLlmValidation({
  context,
  attempts: [
    { ok: true, data: invalidA, meta },
    { ok: true, data: invalidB, meta },
  ],
});

assert.equal(outcome.ok, false);
assert.equal(outcome.usedFallback, true);
assert.ok(outcome.error.length > 0);
assert.equal(
  JSON.stringify(outcome.report.summary),
  JSON.stringify(buildPositionFitReportFallback(context).summary)
);

console.log("testPositionFitReportLlmDoubleFail: OK");