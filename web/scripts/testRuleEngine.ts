/**
 * Тесты движка правил и архетипов (ТЗ §5, этап 2).
 */
import assert from "node:assert/strict";

import { evaluateArchetypes } from "../src/lib/employeeAssessmentReport/rules/evaluateArchetypes";
import { evaluateRiskRules } from "../src/lib/employeeAssessmentReport/rules/evaluateRiskRules";
import type { ScoreCard } from "../src/lib/employeeAssessmentReport/types/scoreCardTypes";

function syntheticPassengerProfile(): ScoreCard[] {
  return [
    {
      method_id: "gerchikov_motivation",
      method_name: "Герчиков",
      session_id: "test",
      completed_at: new Date().toISOString(),
      status: "ok",
      answered: 16,
      expected: 16,
      scales: [],
      category: { primary: "LU", secondary: "PA" },
      quality_flags: [],
    },
    {
      method_id: "rotter_locus",
      method_name: "Роттер",
      session_id: "test",
      completed_at: new Date().toISOString(),
      status: "ok",
      answered: 29,
      expected: 29,
      scales: [
        {
          scale_id: "locus",
          name: "Локус",
          raw: -5,
          level: "low",
          level_label: "Внешний",
          norm_band: null,
          direction: "neutral",
          evidence_id: "rotter.locus",
        },
      ],
      category: { locus: "external" },
      quality_flags: [],
    },
    {
      method_id: "rukavishnikov_burnout",
      method_name: "Рукавишников",
      session_id: "test",
      completed_at: new Date().toISOString(),
      status: "ok",
      answered: 72,
      expected: 72,
      scales: [
        {
          scale_id: "PM",
          name: "ПМ",
          raw: 38,
          level: "low",
          level_label: "низкий",
          norm_band: null,
          direction: "higher_is_better",
          evidence_id: "rukavishnikov.PM",
        },
      ],
      category: null,
      quality_flags: [],
    },
  ];
}

const cards = syntheticPassengerProfile();
const risks = evaluateRiskRules(cards, []);
const shirking = risks.find((r) => r.rule_id === "rule_shirking");
assert.ok(shirking, "rule_shirking");
assert.ok(shirking!.level === "medium" || shirking!.level === "high", shirking!.level);

const archetypes = evaluateArchetypes(cards, []);
const passenger = archetypes.find((a) => a.id === "passenger");
assert.ok(passenger, "passenger archetype");
assert.ok(passenger!.match >= 60, `match=${passenger!.match}`);

const misconduct = risks.find((r) => r.rule_id === "rule_misconduct");
assert.ok(misconduct && misconduct.level !== "not_assessed", misconduct?.level);

console.log("testRuleEngine: OK");