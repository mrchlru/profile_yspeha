/**
 * Собирает эталонные фикстуры сценария 6 (ответы → ScoreCard).
 * Запуск: npx tsx scripts/buildPositionFitReferenceFixtures.ts
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

import type { AuditAnswersMap } from "@/lib/audit/auditAnswers";
import { buildMethodScoreCardsForSession } from "@/lib/employeeAssessmentReport/scorecard/buildMethodScoreCards";

const SOURCE_ANSWERS = path.resolve(
  "C:/Users/Роман/Downloads/otvety_Полушкин_Дмитрий_09.12.2026,-16-1.json"
);
const OUT_DIR = path.join(process.cwd(), "test-fixtures/position-fit");

type ExportPayload = {
  person: string;
  folderKey: string;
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

function main(): void {
  const raw = JSON.parse(readFileSync(SOURCE_ANSWERS, "utf8")) as ExportPayload;
  const session = raw.byTest.audit_middle.sessions[0];
  if (!session) {
    throw new Error("Нет сессии audit_middle");
  }

  const auditAnswers: AuditAnswersMap = {};
  for (const step of session.answers.methodologySteps) {
    auditAnswers[step.stepIndex] = step.responses;
  }

  const scorecards = buildMethodScoreCardsForSession({
    sessionId: session.sessionId,
    completedAt: "2026-11-11T17:12:08.000Z",
    auditAnswers,
  });

  const sanitizedExport = {
    schemaVersion: 2,
    folderKey: "candidate:тестов:тест:1990-01-01",
    exportedAt: "2026-12-16T00:00:00Z",
    person: "Тестов Тест",
    summary: raw.summary,
    byTest: {
      audit_middle: {
        ...raw.byTest.audit_middle,
        sessions: raw.byTest.audit_middle.sessions.map((row) => ({
          ...row,
          lastName: "Тестов",
          firstName: "Тест",
          folderKey: "candidate:тестов:тест:1990-01-01",
        })),
      },
    },
  };

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(
    path.join(OUT_DIR, "answers_reference.json"),
    `${JSON.stringify(sanitizedExport, null, 2)}\n`,
    "utf8"
  );
  writeFileSync(
    path.join(OUT_DIR, "scorecards_reference.json"),
    `${JSON.stringify(scorecards, null, 2)}\n`,
    "utf8"
  );
  console.log(`scorecards: ${String(scorecards.length)} → ${OUT_DIR}`);
}

main();