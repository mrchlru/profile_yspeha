/**
 * Регрессия норм ScoreCard (ТЗ §2, §10): ПМ=48, границы, реестр, Маслач PA.
 */
import assert from "node:assert/strict";

import {
  burnoutBand,
  burnoutBandLabel,
} from "../src/lib/audit/report/computeMbiStep19";
import {
  classifyMaslachPa,
  classifyMaslachEe,
} from "../src/lib/burnout/maslachBurnoutInterpretation";
import { validateAssessmentMethodRegistry } from "../src/lib/employeeAssessmentReport/scorecard/methodsRegistry";
import { rukavishnikovNarrativeResultPhrase } from "../src/lib/audit/report/rukavishnikovNarrativePhrase";
import { cfitIqToAuditedLevel, stressResilienceFromTypeASum } from "../src/lib/audit/report/auditScoreCardNorms";
import { rukavishnikovBandToScoreLevel } from "../src/lib/employeeAssessmentReport/scorecard/scoreCardLevel";

function assertPmBand(score: number, expectedBand: string, expectedLevel: string): void {
  const band = burnoutBand("pm", score);
  const label = burnoutBandLabel("pm", score);
  assert.equal(band, expectedBand, `pm=${score} band`);
  assert.ok(label.includes("высокий") || label.includes("низкий") || label.includes("средний") || label.includes("крайне"), label);
  assert.equal(rukavishnikovBandToScoreLevel(band), expectedLevel);
}

assertPmBand(46, "mid", "medium");
assertPmBand(47, "high", "high");
assertPmBand(48, "high", "high");
assertPmBand(51, "high", "high");
assertPmBand(52, "extremely_high", "very_high");

assert.equal(burnoutBand("pi", 21), "mid");
assert.equal(burnoutBand("pi", 40), "high");

assert.equal(classifyMaslachPa(38), "high");
assert.equal(classifyMaslachEe(16), "medium");
assert.equal(classifyMaslachEe(25), "high");

assert.equal(rukavishnikovNarrativeResultPhrase("pm", 46), "Среднее значение");
assert.equal(cfitIqToAuditedLevel(100).level, "medium");
assert.equal(stressResilienceFromTypeASum(15).level, "high");
assert.equal(stressResilienceFromTypeASum(25).level, "low");

const registryErrors = validateAssessmentMethodRegistry();
assert.equal(registryErrors.length, 0, registryErrors.join("; "));

console.log("testScoreCardNorms: OK");