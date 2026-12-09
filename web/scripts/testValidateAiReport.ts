import assert from "node:assert/strict";

import { buildConstructConsistencyMatrix } from "../src/lib/employeeAssessmentReport/constructs/buildConstructConsistencyMatrix";
import { validateAiReport } from "../src/lib/employeeAssessmentReport/validateAiReport";
import type { EmployeeAssessmentAiReportV1 } from "../src/lib/employeeAssessmentReport/types/aiReportTypes";
import type { ScoreCard } from "../src/lib/employeeAssessmentReport/types/scoreCardTypes";

const scorecards: ScoreCard[] = [
  {
    method_id: "rukavishnikov_burnout",
    method_name: "Рукавишников",
    session_id: "s1",
    completed_at: "2026-01-01",
    status: "ok",
    answered: 50,
    expected: 50,
    scales: [
      {
        scale_id: "pi",
        name: "ПИ",
        raw: 21,
        level: "medium",
        level_label: "среднее",
        norm_band: null,
        direction: "higher_is_worse",
        evidence_id: "rukavishnikov.pi",
      },
    ],
    category: null,
    quality_flags: [],
  },
];

const baseReport: EmployeeAssessmentAiReportV1 = {
  constructs: [
    {
      construct_id: "burnout",
      verdict: "Истощение умеренное по текущему замеру ПИ 21.",
      level: "medium",
      sources: ["rukavishnikov.pi"],
      divergence: "none",
      confidence: "high",
    },
  ],
  summary: {
    verdict:
      "Сотрудник демонстрирует умеренное истощение (ПИ 21) при сохранении работоспособности; главный риск — накопление нагрузки без перераспределения задач.",
    axes: [],
    top_strengths: [{ text: "Дисциплина", evidence: ["rukavishnikov.pi"] }],
    top_risks: [],
    recommendation: "conditional",
    recommendation_conditions: ["Проверить нагрузку"],
  },
  method_sections: [
    {
      method_id: "rukavishnikov_burnout",
      interpretation: "ПИ 21 — средний уровень, на планёрке может копить раздражение.",
      work_predictions: ["Снижает инициативу после смены"],
      links: [],
      confidence: "high",
      evidence: ["rukavishnikov.pi"],
    },
  ],
  portrait: {
    who: "Практичный исполнитель",
    drivers: "Стабильность",
    work_style: "Рутина",
    communication_conflict: "Сдержан",
    under_pressure: "Замыкается",
    money_rules_control: "Следует регламенту",
    learning_growth: "Точечно",
    leadership: "Ограничен",
    thrives_in: "Понятный регламент",
    fails_in: "Хаос",
    evidence: ["rukavishnikov.pi"],
  },
  archetype_comment: [],
  risks: [],
  contradictions: [],
  manager_recommendations: {
    motivate: ["Чёткие цели"],
    do_not_use: ["Публичная критика"],
    control: ["Еженедельный чек"],
    avoid: ["Двойные смены"],
    plan_90_days: [{ day: 30, checkpoint: "Нагрузка", success_criteria: "Нет переработок" }],
  },
  interview_questions: [
    {
      question: "Как снижаете стресс после смены?",
      checks: "ПИ",
      red_flag_answer: "Никак",
    },
  ],
  dynamics_comment: null,
  data_limitations: [],
};

const matrix = buildConstructConsistencyMatrix(scorecards, []);
const ok = validateAiReport(baseReport, {
  scorecards,
  rule_flags: [],
  missing_methods: [],
  construct_matrix: matrix,
  report_audience: "hr_full",
});
assert.equal(ok.ok, true);

const bad = { ...baseReport, summary: { ...baseReport.summary, verdict: "депрессия" } };
const fail = validateAiReport(bad, {
  scorecards,
  rule_flags: [],
  missing_methods: [],
  construct_matrix: matrix,
  report_audience: "hr_full",
});
assert.equal(fail.ok, false);

console.log("testValidateAiReport: OK");