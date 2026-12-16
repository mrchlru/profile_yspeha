/**
 * Регресс старых отчётов аудита: нормы ПМ и фраза нарратива не сломаны.
 */
import assert from "node:assert/strict";

import { burnoutBand } from "../src/lib/audit/report/computeMbiStep19";
import { rukavishnikovNarrativeResultPhrase } from "../src/lib/audit/report/rukavishnikovNarrativePhrase";
import { validateAssessmentMethodRegistry } from "../src/lib/employeeAssessmentReport/scorecard/methodsRegistry";

assert.equal(burnoutBand("pm", 46), "mid");
assert.equal(rukavishnikovNarrativeResultPhrase("pm", 46), "Среднее значение");
assert.equal(rukavishnikovNarrativeResultPhrase("pm", 52), "Крайне высокое значение");

const registryErrors = validateAssessmentMethodRegistry();
assert.equal(registryErrors.length, 0, registryErrors.join("; "));

console.log("testAuditReportRegression: OK");
