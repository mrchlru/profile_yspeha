/**
 * Сценарий 8: нарушения валидатора → retry; двойная неудача → fallback;
 * invalid JSON ×2; тревожность; успешный retry.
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
const validPayload = JSON.parse(
  readFileSync(path.join(dir, "report_ai_reference.json"), "utf8")
) as ReturnType<typeof buildPositionFitReportFallback>;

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

const meta = positionFitLlmTestMeta();
const valid = buildPositionFitReportFallback(context);

function assertRejects(summary: string, label: string): void {
  const checked = validatePositionReportAi({
    context,
    payload: { ...valid, summary },
  });
  assert.equal(checked.ok, false, label);
}

assertRejects("Соответствие по шкале 512 баллов.", "число вне контекста");
assertRejects("Высокая тревожность мешает работе.", "тревожность");
assertRejects("Есть риск саботажа на месте.", "саботаж");

const methodScrubbed = validatePositionReportAi({
  context,
  payload: { ...valid, summary: "Кандидат по CFIT и КОС показал средний уровень." },
});
assert.equal(methodScrubbed.ok, true, "названия методик вычищаются");
assert.equal(methodScrubbed.ok && /cfit|кос/i.test(methodScrubbed.data.summary), false);

const hedgeScrubbed = validatePositionReportAi({
  context,
  payload: { ...valid, summary: "Возможно, кандидат подойдёт по факту." },
});
assert.equal(hedgeScrubbed.ok, true, "смягчители вычищаются, отчёт принимается");
assert.equal(hedgeScrubbed.ok && hedgeScrubbed.data.summary.includes("возможно"), false);

const doubleJsonFail = resolvePositionFitReportLlmValidation({
  context,
  attempts: [
    { ok: false, error: "JSON не прошёл проверку: Unexpected token" },
    { ok: false, error: "JSON не прошёл проверку: Unexpected end" },
  ],
});
assert.equal(doubleJsonFail.ok, false);
assert.equal(doubleJsonFail.usedFallback, true);

const doubleValidationFail = resolvePositionFitReportLlmValidation({
  context,
  attempts: [
    {
      ok: true,
      data: { ...valid, summary: "Высокая тревожность мешает работе." },
      meta,
    },
    {
      ok: true,
      data: { ...valid, summary: "Есть риск саботажа на месте." },
      meta,
    },
  ],
});
assert.equal(doubleValidationFail.ok, false);
assert.equal(doubleValidationFail.usedFallback, true);

const retryOk = resolvePositionFitReportLlmValidation({
  context,
  attempts: [
    {
      ok: true,
      data: { ...valid, summary: "Высокая тревожность мешает работе." },
      meta,
    },
    { ok: true, data: validPayload, meta },
  ],
});
assert.equal(retryOk.ok, true);
assert.equal(retryOk.usedFallback, false);

console.log("testPositionFitReportLlmDoubleFail: OK");
