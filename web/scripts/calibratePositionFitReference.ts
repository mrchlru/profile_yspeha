import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { computePositionFitScore } from "../src/lib/employeeAssessmentReport/fit/computePositionFitScore";
import type {
  PositionProfileV1,
  PositionRequirement,
} from "../src/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import type { ScoreCard } from "../src/lib/employeeAssessmentReport/types/scoreCardTypes";

const scorecards = JSON.parse(
  readFileSync(
    path.join(process.cwd(), "test-fixtures/position-fit/scorecards_reference.json"),
    "utf8"
  )
) as ScoreCard[];

const baseRequirements: PositionRequirement[] = [
  {
    id: "r_org",
    label: "Организаторские способности",
    evidence: "kos.organization",
    op: "level_gte",
    value: "high",
    type: "must",
    weight: 3,
  },
  {
    id: "r_comm",
    label: "Коммуникативные способности",
    evidence: "kos.communication",
    op: "level_gte",
    value: "high",
    type: "must",
    weight: 3,
  },
  {
    id: "r_iq",
    label: "Интеллект",
    evidence: "cfit.iq",
    op: "raw_gte",
    value: 100,
    type: "must",
    weight: 3,
  },
  {
    id: "r_resp",
    label: "Ответственность",
    evidence: "responsibility.level",
    op: "level_gte",
    value: "high",
    type: "must",
    weight: 3,
  },
  {
    id: "r_risk",
    label: "Склонность к риску",
    evidence: "risk.propensity",
    op: "level_lte",
    value: "medium",
    type: "must",
    weight: 3,
  },
  {
    id: "r_logic",
    label: "Логическое мышление",
    evidence: "logic.sum",
    op: "raw_gte",
    value: 50,
    type: "must",
    weight: 3,
  },
  {
    id: "r_integrity",
    label: "Надёжность",
    evidence: "integrity.level",
    op: "level_gte",
    value: "high",
    type: "must",
    weight: 3,
  },
  {
    id: "r_stress",
    label: "Стрессоустойчивость",
    evidence: "stress.resilience",
    op: "level_gte",
    value: "high",
    type: "desired",
    weight: 2,
  },
  {
    id: "r_goal",
    label: "Целеустремлённость",
    evidence: "goal.sum",
    op: "level_gte",
    value: "high",
    type: "desired",
    weight: 2,
  },
  {
    id: "r_adapt",
    label: "Адаптивность",
    evidence: "adapt.flex",
    op: "level_gte",
    value: "high",
    type: "desired",
    weight: 2,
  },
  {
    id: "r_rowe",
    label: "Стиль действия",
    evidence: "rowe.action",
    op: "level_gte",
    value: "high",
    type: "desired",
    weight: 2,
  },
  {
    id: "r_pi",
    label: "Психоэмоциональное истощение",
    evidence: "rukavishnikov.PI",
    op: "raw_lte",
    value: 30,
    type: "desired",
    weight: 2,
  },
  {
    id: "r_pm",
    label: "Профессиональная мотивация",
    evidence: "rukavishnikov.PM",
    op: "raw_gte",
    value: 45,
    type: "desired",
    weight: 2,
  },
  {
    id: "r_lo",
    label: "Личностное отдаление",
    evidence: "rukavishnikov.LO",
    op: "raw_lte",
    value: 31,
    type: "desired",
    weight: 2,
  },
  {
    id: "r_process",
    label: "Процессный стиль решений",
    evidence: "rowe.process",
    op: "level_gte",
    value: "medium",
    type: "desired",
    weight: 2,
  },
];

function evalProfile(requirements: PositionRequirement[]): ReturnType<typeof computePositionFitScore> {
  const profile: PositionProfileV1 = {
    id: "manager_reference_v2",
    version: 2,
    title: "Управляющий",
    description: "Эталон заключения v2 (сценарий 6)",
    key_tasks: [],
    stop_factors: [],
    requirements,
  };
  return computePositionFitScore({ profile, scorecards, rule_flags: [] });
}

/** Подбор веса r_org для целевых 72% при фиксированных 15 требованиях. */
function main(): void {
  let bestOrgWeight = 3;
  let bestLoWeight = 2;
  let bestGap = Number.POSITIVE_INFINITY;
  for (let orgWeight = 1; orgWeight <= 5; orgWeight += 1) {
    for (let loWeight = 1; loWeight <= 3; loWeight += 1) {
      const reqs = baseRequirements.map((row) => {
        if (row.id === "r_org") {
          return { ...row, weight: orgWeight };
        }
        if (row.id === "r_lo") {
          return { ...row, weight: loWeight };
        }
        return { ...row };
      });
      const fit = evalProfile(reqs);
      const gap =
        Math.abs((fit.fit_percent ?? 0) - 72) +
        Math.abs(fit.unknown_weight_share - 0.17) * 40;
      if (gap < bestGap) {
        bestGap = gap;
        bestOrgWeight = orgWeight;
        bestLoWeight = loWeight;
      }
    }
  }

  const requirements = baseRequirements.map((row) => {
    if (row.id === "r_org") {
      return { ...row, weight: bestOrgWeight };
    }
    if (row.id === "r_lo") {
      return { ...row, weight: bestLoWeight };
    }
    return { ...row };
  });
  const fit = evalProfile(requirements);
  const outPath = path.join(process.cwd(), "test-fixtures/position-fit/profile_manager_reference_v2.json");
  const profileV1: PositionProfileV1 = {
    id: "manager_reference_v2",
    version: 2,
    title: "Управляющий",
    description: "Эталон заключения v2 (сценарий 6)",
    key_tasks: [],
    stop_factors: [],
    requirements,
  };
  writeFileSync(outPath, `${JSON.stringify(profileV1, null, 2)}\n`);

  console.log(
    JSON.stringify({
      orgWeight: bestOrgWeight,
      loWeight: bestLoWeight,
      fit_percent: fit.fit_percent,
      verdict: fit.verdict,
      final: fit.final,
      unknown_weight_share: fit.unknown_weight_share,
    })
  );
}

main();