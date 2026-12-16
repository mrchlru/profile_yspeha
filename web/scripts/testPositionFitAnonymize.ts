/**
 * Обезличивание для position-fit LLM.
 */
import assert from "node:assert/strict";

import {
  anonymizeDisplayNameForAi,
  anonymizeSessionRefForAi,
  scrubPersonalDataFromTextForAi,
} from "../src/lib/employeeAssessmentReport/anonymizeSubjectForAi";

assert.equal(anonymizeDisplayNameForAi("Полушкин Дмитрий Иванович"), "Полушкин Д.");
assert.equal(anonymizeDisplayNameForAi("Тестов"), "Тестов");

assert.equal(anonymizeSessionRefForAi("clxyz012345678901234567890"), "clxyz012345678901234567890");
assert.match(anonymizeSessionRefForAi("Иванов|audit|abc"), /^ref_[0-9a-f]+$/);

const scrubbed = scrubPersonalDataFromTextForAi(
  "Связь: a@b.ru, +7 (900) 111-22-33, р. 01.02.1990"
);
assert.ok(!scrubbed.includes("@"));
assert.ok(!scrubbed.includes("900"));
assert.ok(!scrubbed.includes("1990"));

console.log("testPositionFitAnonymize: OK");
