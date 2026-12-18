/**
 * Repair: покрытие flaws + scrub «возможно» + норма 100.
 */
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

const valid = buildPositionFitReportFallback(context);
const partialIds = context.requirements
  .filter((row) => row.status === "частично" || row.status === "не выполнено")
  .map((row) => row.id);
assert.ok(partialIds.length > 0, "нужны partial/not_met в фикстуре");

const incomplete = {
  ...valid,
  summary: "Возможно, соответствие около 100 по норме интеллекта.",
  flaws: valid.flaws.filter((flaw) => !flaw.requirement_ids.includes(partialIds[0]!)),
};
const checked = validatePositionReportAi({ context, payload: incomplete });
assert.equal(checked.ok, true, checked.ok ? "" : checked.issues.map((i) => i.message).join("; "));
assert.ok(
  checked.ok &&
    checked.data.flaws.some((flaw) => flaw.requirement_ids.includes(partialIds[0]!)),
  "недостающий flaw должен быть дописан"
);
assert.equal(checked.ok && /возможно/i.test(checked.data.summary), false);

const withStopFactorId = {
  ...valid,
  summary: "По CFIT интеллект в норме.",
  flaws: [
    {
      title: "Стоп",
      short: "Стоп",
      requirement_ids: ["r_gerch_not_in", partialIds[0]!],
      duty_refs: ["unknown_duty"],
      data: "x",
      impact: "y",
      action: "z",
    },
  ],
};
const stopCheck = validatePositionReportAi({ context, payload: withStopFactorId });
assert.equal(stopCheck.ok, true, stopCheck.ok ? "" : stopCheck.issues.map((i) => i.message).join("; "));
assert.equal(
  stopCheck.ok && stopCheck.data.flaws.some((f) => f.requirement_ids.includes("r_gerch_not_in")),
  false
);
assert.equal(stopCheck.ok && /cfit/i.test(JSON.stringify(stopCheck.data)), false);

const withInternalIds = {
  ...valid,
  summary: "Для d_ops важно качество r_org.",
};
const idCheck = validatePositionReportAi({ context, payload: withInternalIds });
assert.equal(idCheck.ok, true, idCheck.ok ? "" : idCheck.issues.map((i) => i.message).join("; "));
assert.equal(idCheck.ok && /d_ops|r_org/i.test(idCheck.data.summary), false);

const sixFlaws = {
  ...valid,
  flaws: Array.from({ length: 6 }, (_, index) => ({
    title: `Недостаток ${String(index + 1)}`,
    short: `Недостаток ${String(index + 1)}`,
    requirement_ids: partialIds[0] ? [partialIds[0]] : [],
    duty_refs: [] as string[],
    data: "x",
    impact: "y",
    action: "z",
  })),
};
const coverageCheck = validatePositionReportAi({ context, payload: sixFlaws });
assert.equal(
  coverageCheck.ok,
  true,
  coverageCheck.ok ? "" : coverageCheck.issues.map((i) => i.message).join("; ")
);
if (coverageCheck.ok) {
  for (const reqId of partialIds) {
    assert.ok(
      coverageCheck.data.flaws.some((flaw) => flaw.requirement_ids.includes(reqId)),
      `нет покрытия ${reqId}`
    );
  }
}

console.log("testRepairPositionReportAi: OK");
