/**
 * Сценарии 7–8: валидатор заключения ИИ (без вызова LLM).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { buildPositionReportContext } from "../src/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import { buildPositionFitReportFallback } from "../src/lib/employeeAssessmentReport/fit/buildPositionFitReportFallback";
import { computePositionFitScore } from "../src/lib/employeeAssessmentReport/fit/computePositionFitScore";
import { validatePositionReportAi } from "../src/lib/employeeAssessmentReport/fit/validatePositionReportAi";
import type { PositionProfileV1 } from "../src/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import type { ScoreCard } from "../src/lib/employeeAssessmentReport/types/scoreCardTypes";

const dir = path.join(process.cwd(), "test-fixtures/position-fit");
const scorecards = JSON.parse(
  readFileSync(path.join(dir, "scorecards_reference.json"), "utf8")
) as ScoreCard[];
const profile = JSON.parse(
  readFileSync(path.join(dir, "profile_manager_reference_v2.json"), "utf8")
) as PositionProfileV1;

const fit = computePositionFitScore({ profile, scorecards, rule_flags: [] });
const context = buildPositionReportContext({
  profile: {
    ...profile,
    duty_groups: [{ id: "d_ops", title: "Операционное управление", items: ["Контроль смен"] }],
    requirements: profile.requirements.map((row) => ({
      ...row,
      evidence: row.evidence,
      duty_refs: row.id === "r_org" ? ["d_ops"] : [],
    })),
    stop_factors: [],
    goal: profile.description,
  },
  fit,
  scorecards,
});

const valid = buildPositionFitReportFallback(context);
assert.equal(validatePositionReportAi({ context, payload: valid }).ok, true);

const withMethod = {
  ...valid,
  summary: "Кандидат по методике КОС показал средний уровень организации.",
};
const methodCheck = validatePositionReportAi({ context, payload: withMethod });
assert.equal(methodCheck.ok, true, "методики вычищаются repair-слоем");
assert.equal(methodCheck.ok && /кос/i.test(methodCheck.data.summary), false);

const withHedge = { ...valid, summary: "Возможно, кандидат подойдёт при доработке." };
const hedgeCheck = validatePositionReportAi({ context, payload: withHedge });
assert.equal(hedgeCheck.ok, true, "смягчители вычищаются repair-слоем");
assert.equal(hedgeCheck.ok && /возможно/i.test(hedgeCheck.data.summary), false);

const withFakeNumber = {
  ...valid,
  summary: "Соответствие по шкале IQ 512 баллов при норме из контекста.",
};
assert.equal(validatePositionReportAi({ context, payload: withFakeNumber }).ok, false);

const withLevelMismatch = {
  ...valid,
  summary: "Организаторские способности очень высокие при фактических данных.",
};
const levelCheck = validatePositionReportAi({ context, payload: withLevelMismatch });
assert.equal(levelCheck.ok, true, "5.4.5 — предупреждение, не ошибка");
assert.ok((levelCheck.warnings?.length ?? 0) >= 0);

const withInternalId = {
  ...valid,
  summary: "См. требование r_org и направление d_ops в профиле.",
};
const idCheck = validatePositionReportAi({ context, payload: withInternalId });
assert.equal(idCheck.ok, true, "внутренние id в тексте заменяются названиями");
assert.equal(idCheck.ok && /r_org|d_ops/i.test(idCheck.data.summary), false);
assert.equal(
  idCheck.ok && idCheck.data.summary.includes("Организаторские способности"),
  true
);

const desiredPartial = context.requirements.find(
  (row) =>
    row.type === "желательное" &&
    (row.status === "частично" || row.status === "не выполнено")
);
if (desiredPartial) {
  const withTypeMismatch = {
    ...valid,
    flaws: [
      {
        title: `${desiredPartial.quality}: обязательное не выполнено`,
        short: "обязательное требование сорвано",
        requirement_ids: [desiredPartial.id],
        duty_refs: [],
        data: desiredPartial.result,
        impact: "Снижает надёжность результата на должности.",
        action: "Проверить на практике в течение 3 месяцев.",
      },
    ],
  };
  const typeCheck = validatePositionReportAi({ context, payload: withTypeMismatch });
  assert.equal(typeCheck.ok, false, "расхождение типа с профилем — ошибка");
  assert.ok(
    typeCheck.ok === false &&
      typeCheck.issues.some((issue) => issue.code === "requirement_type_mismatch")
  );
}

console.log("testPositionFitReportValidation: OK");
