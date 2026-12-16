/**
 * Приёмка 0.5: новая анкета → profSbScore без missing; старая → missing.
 */
import assert from "node:assert/strict";

import { computeProfSbScore } from "../src/lib/profSb/computeProfSbScore";
import { mapStep4ToProfSbInput } from "../src/lib/profSb/mapStep4ToProfSbInput";
import { createEmptyStep4Data, type Step4Data } from "../src/lib/step4/step4Types";

const filledAt = new Date(Date.UTC(2025, 8, 14));

function buildCompleteStep4(): Step4Data {
  const data = createEmptyStep4Data();
  data.personal = {
    ...data.personal,
    lastName: "Тестов",
    firstName: "Тест",
    gender: "male",
    birthDate: "1990-05-15",
    maritalStatus: "married",
    childrenCount: "1",
    childrenBirthDates: "10.10.2020",
    childrenCare: "nursery",
    registration: "same_city",
    travelTime: "lt_30",
    dependentsCount: "0",
    creditSalaries: "0",
    companyCreditSalaries: "0",
  };
  data.educationLevel = "higher_full_time";
  data.additionalEducation = "none";
  data.educationEntries = [
    { yearStart: "2008", yearEnd: "2012", institution: "ВУЗ", specialty: "Менеджмент" },
  ];
  data.currentWork = {
    ...data.currentWork,
    organization: "ООО Тест",
    position: "Менеджер",
    startDate: "2020-01",
    matchesEducation: "yes",
    subordinates: "5",
  };
  data.specialExperience = [
    {
      directionKey: "business_processes",
      direction: "Бизнес-процессы",
      role: "executor",
      withinProject: "yes",
      duration: "gt_1y",
      organization: "ООО Тест",
    },
  ];
  return data;
}

function buildLegacySparseStep4(): Step4Data {
  const data = createEmptyStep4Data();
  data.personal = {
    ...data.personal,
    lastName: "Старый",
    firstName: "Кандидат",
    gender: "female",
    birthDate: "1985-01-01",
    maritalStatus: "single",
    travelTime: "60-90",
    childrenCount: "0",
  };
  data.educationLevel = "secondary";
  data.currentWork = {
    ...data.currentWork,
    organization: "Фирма",
    position: "Сотрудник",
    startDate: "2015-06",
    matchesEducation: "no",
    subordinates: "0",
  };
  return data;
}

const completeInput = mapStep4ToProfSbInput(buildCompleteStep4(), filledAt);
const completeScore = computeProfSbScore(completeInput);
assert.equal(completeScore.missing.length, 0, `новая анкета missing=${completeScore.missing.join(",")}`);
assert.ok(completeScore.profSb > 0);

const legacyInput = mapStep4ToProfSbInput(buildLegacySparseStep4(), filledAt);
const legacyScore = computeProfSbScore(legacyInput);
assert.ok(legacyScore.missing.includes("registration"), "старая анкета: нет прописки");
assert.ok(legacyScore.missing.length > 0);

console.log("testProfSbStep4Mapping: OK");
