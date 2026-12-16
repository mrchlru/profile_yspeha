/**
 * Сценарий 1: ScoreCard из эталонного JSON ответов.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import type { AuditAnswersMap } from "../src/lib/audit/auditAnswers";
import { buildMethodScoreCardsForSession } from "../src/lib/employeeAssessmentReport/scorecard/buildMethodScoreCards";
import type { ScoreCard, ScoreCardScale } from "../src/lib/employeeAssessmentReport/types/scoreCardTypes";

const FIXTURE = path.join(process.cwd(), "test-fixtures/position-fit/answers_reference.json");

type AnswersExport = {
  byTest: {
    audit_middle: {
      sessions: ReadonlyArray<{
        sessionId: string;
        answers: {
          methodologySteps: ReadonlyArray<{
            stepIndex: number;
            responses: Record<string, string>;
          }>;
        };
      }>;
    };
  };
};

function scale(cards: ReadonlyArray<ScoreCard>, evidenceId: string): ScoreCardScale {
  for (const scorecard of cards) {
    const row = scorecard.scales.find((item) => item.evidence_id === evidenceId);
    if (row) {
      return row;
    }
  }
  throw new Error(`нет шкалы ${evidenceId}`);
}

function card(cards: ReadonlyArray<ScoreCard>, methodId: string): ScoreCard {
  const row = cards.find((item) => item.method_id === methodId);
  assert.ok(row, `нет карточки ${methodId}`);
  return row;
}

const raw = JSON.parse(readFileSync(FIXTURE, "utf8")) as AnswersExport;
const session = raw.byTest.audit_middle.sessions[0];
assert.ok(session, "нет сессии audit_middle");

const auditAnswers: AuditAnswersMap = {};
for (const step of session.answers.methodologySteps) {
  auditAnswers[step.stepIndex] = step.responses;
}

const scorecards = buildMethodScoreCardsForSession({
  sessionId: session.sessionId,
  completedAt: "2026-11-11T17:12:08.000Z",
  auditAnswers,
});

assert.equal(scorecards.length, 13);

const rowe = card(scorecards, "rowe_decision_styles");
assert.equal(scale(scorecards, "rowe.action").raw, 14);
assert.equal(scale(scorecards, "rowe.process").raw, 5);
assert.equal(scale(scorecards, "rowe.people").raw, 10);
assert.equal(scale(scorecards, "rowe.future").raw, 10);

const cfit = card(scorecards, "cfit_intelligence");
assert.equal(scale(scorecards, "cfit.iq").raw, 90);
assert.equal(scale(scorecards, "cfit.iq").level, "medium");
assert.ok(cfit.quality_flags.includes("same_answer_pattern"));
assert.ok(cfit.quality_flags.includes("items_not_shown"));

assert.equal(scale(scorecards, "goal.sum").raw, 26);
assert.equal(scale(scorecards, "goal.sum").level, "high");
assert.equal(scale(scorecards, "adapt.flex").raw, 7);
assert.equal(scale(scorecards, "adapt.flex").level, "high");

const rotter = card(scorecards, "rotter_locus");
assert.equal(rotter.status, "ok");
assert.equal(rotter.expected, 23);
assert.equal(scale(scorecards, "responsibility.level").level, "high");

assert.equal(scale(scorecards, "rukavishnikov.PM").raw, 46);
assert.equal(scale(scorecards, "rukavishnikov.PM").level, "medium");
assert.equal(scale(scorecards, "stress.resilience").level, "low");
assert.match(scale(scorecards, "stress.resilience").level_label, /ниже среднего/i);

console.log("testPositionFitScorecardReference: OK");