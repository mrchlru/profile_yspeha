/**
 * Сценарий 11: импорт заполненных бланков и roundtrip import → export → import.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { exportPositionProfileWorkbook } from "../src/lib/positionProfiles/excel/exportPositionProfileWorkbook";
import { parsePositionProfileWorkbook } from "../src/lib/positionProfiles/excel/parsePositionProfileWorkbook";
import { computePositionFitScore } from "../src/lib/employeeAssessmentReport/fit/computePositionFitScore";
import type { ScoreCard } from "../src/lib/employeeAssessmentReport/types/scoreCardTypes";
import { mergeBlankProfileWithAiDraft } from "../src/lib/positionProfiles/mergeBlankProfileWithAiDraft";
import { positionProfileV2ToV1 } from "../src/lib/positionProfiles/positionProfileV2ToV1";
import { validatePositionProfileForPublish } from "../src/lib/positionProfiles/validatePositionProfileV2";
import type {
  PositionProfileV2,
  PositionRequirementV2,
} from "../src/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";

const EXAMPLES = path.join(process.cwd(), "docs/examples/position-profile");

const ALL_FORM_FIELDS = [
  "age", "sex", "marital_status", "education", "experience", "subsystem", "manager",
  "subordinates", "interactions", "work_character", "competencies",
  "profsb_experience_note", "profsb_environment_note", "profsb_education_note",
] as const;

type ReqSnap = {
  id: string;
  evidence: string | null;
  op: string | undefined;
  value: string | number | ReadonlyArray<string> | undefined;
  type: string;
  weight: number;
};

type ExampleCase = {
  fileName: string;
  expectedTitle: string;
  minRequirements: number;
  dutyGroups: number;
};

const CASES: ReadonlyArray<ExampleCase> = [
  {
    fileName: "example-manager-sales.xls",
    expectedTitle: "Менеджер отдела продаж",
    minRequirements: 16,
    dutyGroups: 4,
  },
  {
    fileName: "Профиль_должности_Управляющий.xlsx",
    expectedTitle: "Управляющий рестораном",
    minRequirements: 16,
    dutyGroups: 7,
  },
  {
    fileName: "Профиль_должности_Шеф-повар.xlsx",
    expectedTitle: "Шеф-повар",
    minRequirements: 16,
    dutyGroups: 8,
  },
];

function snapshotRequirements(profile: PositionProfileV2): ReqSnap[] {
  return profile.requirements
    .map((row) => ({
      id: row.id,
      evidence: row.evidence,
      op: row.op,
      value: normalizeValue(row.value),
      type: row.type,
      weight: row.weight,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

function normalizeValue(
  value: PositionRequirementV2["value"]
): string | number | ReadonlyArray<string> | undefined {
  if (Array.isArray(value)) {
    return [...value].sort();
  }
  if (typeof value === "number") {
    return value;
  }
  if (typeof value === "string") {
    return value.trim();
  }
  return value;
}

function assertRequirementsEqual(
  left: PositionProfileV2,
  right: PositionProfileV2,
  message: string
): void {
  const a = snapshotRequirements(left);
  const b = snapshotRequirements(right);
  assert.equal(a.length, b.length, `${message}: число требований`);
  for (let index = 0; index < a.length; index += 1) {
    const rowA = a[index];
    const rowB = b[index];
    assert.deepEqual(rowA, rowB, `${message}: ${rowA?.id ?? "?"}`);
  }
}

function assertNoDemographicsInFit(profile: PositionProfileV2, label: string): void {
  const banned = /(возраст|пол|семей|прописк)/i;
  for (const row of profile.requirements) {
    assert.ok(!banned.test(row.label), `${label}: «${row.label}» не должно быть в требованиях fit`);
    assert.ok(
      row.evidence !== "profsb.environment" || row.type !== "must",
      `${label}: окружение не must`
    );
  }
}

async function assertRoundtrip(fileName: string, expectedTitle: string, minRequirements: number, dutyGroups: number): Promise<void> {
  const examplePath = path.join(EXAMPLES, fileName);
  const parsed = parsePositionProfileWorkbook({
    data: readFileSync(examplePath),
    fileName,
  });
  assert.equal(parsed.ok, true, parsed.ok ? "" : `${fileName}: ${parsed.error}`);
  if (!parsed.ok) {
    process.exit(1);
  }

  assert.equal(parsed.title, expectedTitle, fileName);
  assert.ok(
    parsed.profile.requirements.length >= minRequirements,
    `${fileName}: мало требований (${String(parsed.profile.requirements.length)})`
  );
  for (const field of ALL_FORM_FIELDS) {
    assert.ok(parsed.profile.form?.[field], `${fileName}: пустое поле формы ${field}`);
  }
  assert.deepEqual(parsed.warnings, [], `${fileName}: предупреждения импорта`);
  assert.equal(parsed.profile.duty_groups.length, dutyGroups, `${fileName}: группы обязанностей`);
  assert.ok(parsed.profile.motivation_fit?.preferred.length, `${fileName}: мотивация`);
  assert.deepEqual(validatePositionProfileForPublish(parsed.profile), [], `${fileName}: публикация`);
  assert.ok(
    !/Возраст|Семейное положение|в браке/i.test(parsed.sourceText),
    `${fileName}: анкетные поля не уходят в ИИ`
  );
  assert.ok(
    parsed.profile.requirements.every((row) => row.evidence),
    `${fileName}: у требований есть evidence`
  );
  assertNoDemographicsInFit(parsed.profile, fileName);

  const numeric = parsed.profile.requirements.filter(
    (row) => row.op === "raw_gte" || row.op === "raw_lte"
  );
  assert.ok(numeric.length >= 1, `${fileName}: числовые пороги распознаны`);

  const exported = await exportPositionProfileWorkbook({
    ...parsed.profile,
    title: parsed.title,
  });
  const reparsed = parsePositionProfileWorkbook({
    data: exported,
    fileName: "roundtrip.xlsx",
  });
  assert.equal(reparsed.ok, true, reparsed.ok ? "" : `${fileName} roundtrip: ${reparsed.error}`);
  if (!reparsed.ok) {
    process.exit(1);
  }

  assert.equal(reparsed.title, parsed.title, `${fileName} title roundtrip`);
  assertRequirementsEqual(parsed.profile, reparsed.profile, `${fileName} roundtrip`);
  assert.deepEqual(reparsed.profile.form, parsed.profile.form, `${fileName} roundtrip: форма`);
  assert.deepEqual(reparsed.profile.stop_factors, parsed.profile.stop_factors, `${fileName} roundtrip: стоп-факторы`);
  assert.deepEqual(reparsed.profile.duty_groups, parsed.profile.duty_groups, `${fileName} roundtrip: обязанности`);
  assertNoDemographicsInFit(reparsed.profile, `${fileName} roundtrip`);
}

function loadSales(): PositionProfileV2 {
  const parsed = parsePositionProfileWorkbook({
    data: readFileSync(path.join(EXAMPLES, "example-manager-sales.xls")),
    fileName: "example-manager-sales.xls",
  });
  assert.ok(parsed.ok);
  return parsed.profile;
}

function card(method_id: string, category: Record<string, unknown>): ScoreCard {
  return {
    method_id, method_name: method_id, session_id: "s", completed_at: "2026-01-01", status: "ok",
    answered: 1, expected: 1, scales: [], category, quality_flags: [],
  };
}

/** Точные значения из бланка менеджера и их работа в расчёте соответствия. */
function assertSalesManagerValues(): void {
  const profile = loadSales();
  const values = Object.fromEntries(profile.requirements.map((r) => [r.id, r.value]));
  assert.deepEqual(values, {
    r_profsb_total: 51, r_iq_profsb: 162, r_profsb_exp: 1, r_profsb_env: 3, r_profsb_edu: 50,
    r_gerch_in: ["ПР"], r_cfit_iq: 111, r_kos_comm: 0.75, r_logic_sum: 20, r_kos_org: 0.75,
    r_keirsey: ["ESFJ", "ISFP", "ESFP"], r_pi: 20, r_thomas_in: ["Компромисс", "Сотрудничество"],
    r_lo: 15, r_thomas_not_in: ["Избегание", "Приспособление"], r_pm: 30,
  });

  const score = (motivation: Record<string, unknown>, conflict: string) =>
    computePositionFitScore({
      profile: positionProfileV2ToV1(profile),
      scorecards: [
        card("gerchikov_motivation", motivation),
        card("thomas_kilmann", { dominant: conflict }),
      ],
      rule_flags: [],
    });
  const statusOf = (fit: ReturnType<typeof score>, id: string) =>
    fit.requirements.find((r) => r.requirement_id === id)?.status;

  const good = score({ primary: "PR", secondary: "IN", counts: { PR: 9, IN: 4 } }, "compromising");
  assert.equal(statusOf(good, "r_gerch_in"), "met");
  assert.equal(statusOf(good, "r_thomas_in"), "met");
  assert.equal(statusOf(good, "r_thomas_not_in"), "met");
  assert.equal(good.motivation_fit?.leading_bucket, "preferred");
  assert.deepEqual(good.stop_factors_triggered, []);

  const bad = score({ primary: "ST", secondary: "PR", counts: { ST: 9, PR: 4 } }, "avoiding");
  assert.equal(statusOf(bad, "r_thomas_not_in"), "not_met");
  assert.deepEqual(bad.stop_factors_triggered, ["r_gerch_not_in"]);
  const tie = score({ primary: "ST", secondary: "PR", counts: { ST: 7, PR: 7 } }, "compromising");
  assert.deepEqual(tie.stop_factors_triggered, [], "равенство с допустимым типом — не стоп");

  const merged = mergeBlankProfileWithAiDraft(profile, {
    ...profile,
    goal: "Цель, написанная ИИ",
    duty_groups: [{ id: "ai", title: "ИИ", items: ["x"] }],
    stop_factors: [],
    form: { education: "от ИИ" },
    requirements: [
      { id: "x1", label: "Интеллект", evidence: "cfit.iq", op: "raw_gte", value: 90, type: "must", weight: 3 },
      { id: "x2", label: "Целеустремлённость", evidence: "goal.sum", op: "level_gte", value: "high", type: "desired", weight: 2, duty_refs: ["ai"] },
    ],
  });
  assert.equal(merged.requirements.find((r) => r.evidence === "cfit.iq")?.value, 111);
  assert.equal(merged.requirements.length, profile.requirements.length + 1);
  assert.equal(merged.form?.education, profile.form?.education);
  assert.deepEqual(merged.stop_factors, profile.stop_factors);
  assert.deepEqual(validatePositionProfileForPublish(merged), []);
}

async function main(): Promise<void> {
  for (const row of CASES) {
    await assertRoundtrip(row.fileName, row.expectedTitle, row.minRequirements, row.dutyGroups);
  }
  assertSalesManagerValues();
  console.log("testPositionProfileExcelRoundtrip: OK");
}

void main();
