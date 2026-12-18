/**
 * Ничья 7/7/7 в Томасе: все с максимумом — ведущие; ни одна не «вторая».
 * Требование not_in по уступчивости → not_met, если уступчивость среди ведущих.
 */
import assert from "node:assert/strict";

import { computePositionFitScore } from "../src/lib/employeeAssessmentReport/fit/computePositionFitScore";
import type { PositionProfileV1 } from "../src/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import type { ScoreCard } from "../src/lib/employeeAssessmentReport/types/scoreCardTypes";
function _leadersFromCounts(counts: Record<string, number>): {
  dominants: string[];
  secondaries: string[];
} {
  const ranked = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
  const max = ranked[0]?.[1] ?? 0;
  const dominants = ranked.filter(([, count]) => count === max).map(([style]) => style);
  const rest = ranked.filter(([, count]) => count < max);
  if (rest.length === 0) {
    return { dominants, secondaries: [] };
  }
  const secondMax = Math.max(...rest.map(([, count]) => count));
  const secondaries = rest.filter(([, count]) => count === secondMax).map(([style]) => style);
  return { dominants, secondaries };
}

const counts777 = {
  competing: 7,
  compromising: 7,
  accommodating: 7,
  avoiding: 5,
  collaborating: 4,
};

const leaders = _leadersFromCounts(counts777);
assert.deepEqual(
  new Set(leaders.dominants),
  new Set(["competing", "compromising", "accommodating"])
);
assert.deepEqual(leaders.secondaries, ["avoiding"]);
assert.ok(
  leaders.dominants.every((style) => !leaders.secondaries.includes(style)),
  "стратегия не может быть и ведущей, и второй"
);

const thomasCard: ScoreCard = {
  method_id: "thomas_kilmann",
  method_name: "Томас–Килманн",
  session_id: "tie777",
  completed_at: "2026-12-17T12:00:00.000Z",
  status: "ok",
  answered: 30,
  expected: 30,
  scales: [],
  category: {
    dominant: leaders.dominants[0],
    dominants: leaders.dominants,
    secondaries: leaders.secondaries,
    counts: counts777,
  },
  quality_flags: [],
};

const profile: PositionProfileV1 = {
  id: "tie_test",
  version: 1,
  title: "Ничья Томас",
  description: "тест",
  key_tasks: [],
  stop_factors: [],
  requirements: [
    {
      id: "r_thomas_not_in",
      label: "Недопустимое поведение в конфликте",
      evidence: "thomas.dominant",
      op: "not_in",
      value: ["accommodating", "avoiding"],
      type: "must",
      weight: 3,
    },
    {
      id: "r_thomas_in",
      label: "Поведение в конфликте",
      evidence: "thomas.dominant",
      op: "in",
      value: ["compromising", "collaborating"],
      type: "desired",
      weight: 2,
    },
  ],
};

const fit = computePositionFitScore({
  profile,
  scorecards: [thomasCard],
  rule_flags: [],
});

const notIn = fit.requirements.find((row) => row.requirement_id === "r_thomas_not_in");
const preferred = fit.requirements.find((row) => row.requirement_id === "r_thomas_in");
assert.ok(notIn);
assert.ok(preferred);
assert.equal(notIn.status, "not_met", "уступчивость среди ведущих → обязательное провалено");
assert.equal(
  preferred.status,
  "met",
  "компромисс среди ведущих → желательное «in» выполнено"
);
assert.equal(fit.verdict, "does_not_fit");
assert.equal(fit.final, true);
assert.match(notIn.comment, /уступчивость/i);
assert.match(preferred.comment, /компромисс/i);

/** Тройная ничья максимума без «вторых» (все 6). */
const allTied = _leadersFromCounts({
  competing: 6,
  collaborating: 6,
  compromising: 6,
  avoiding: 6,
  accommodating: 6,
});
assert.equal(allTied.dominants.length, 5);
assert.equal(allTied.secondaries.length, 0);

console.log("testThomasKilmannTie777: OK");
