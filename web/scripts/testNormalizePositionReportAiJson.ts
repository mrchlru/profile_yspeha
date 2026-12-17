/**
 * Нормализация кривого JSON от Claude к positionReportAiSchema.
 */
import assert from "node:assert/strict";

import { normalizePositionReportAiJson } from "../src/lib/employeeAssessmentReport/fit/normalizePositionReportAiJson";
import { positionReportAiSchema } from "../src/lib/employeeAssessmentReport/fit/positionReportAiSchema";

const messy = {
  summary: "Итог",
  verdict_note: "Мало данных",
  flaws: [
    {
      название: "Слабая коммуникация",
      данные: "Низкий балл",
      "что это значит для должности": "Срывы переговоров",
      "что делать": "Тренинг за 30 дней",
      ids: ["r_kos_comm"],
    },
    "Ещё один недостаток строкой",
  ],
  strengths: [
    "Сильная сторона строкой",
    "Вторая строка",
    "Третья",
    "Четвёртая",
    "Пятая лишняя",
  ],
  conditions: ["Условие 1"],
  psych_state: "Стабильно",
  motivation: "ПР ведущий",
  missing: ["Нет IQ", "Нет опыта"],
};

const normalized = normalizePositionReportAiJson(messy, {
  missing: [
    {
      requirement_id: "r_iq",
      quality: "Интеллект",
      recommendation: "CFIT",
    },
    {
      requirement_id: "r_exp",
      quality: "Опыт",
      recommendation: null,
    },
  ],
});

const parsed = positionReportAiSchema.safeParse(normalized);
assert.equal(parsed.success, true, parsed.success ? "" : parsed.error.message);
assert.equal(parsed.data!.strengths.length, 4);
assert.equal(parsed.data!.flaws[0]?.title, "Слабая коммуникация");
assert.deepEqual(parsed.data!.flaws[0]?.requirement_ids, ["r_kos_comm"]);
assert.equal(parsed.data!.motivation.summary, "ПР ведущий");
assert.equal(parsed.data!.missing[0]?.requirement_id, "r_iq");

console.log("testNormalizePositionReportAiJson: OK");
