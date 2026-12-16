/**
 * Сценарий 11: импорт заполненных бланков и roundtrip import → export → import.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { exportPositionProfileWorkbook } from "../src/lib/positionProfiles/excel/exportPositionProfileWorkbook";
import { parsePositionProfileWorkbook } from "../src/lib/positionProfiles/excel/parsePositionProfileWorkbook";
import type {
  PositionProfileV2,
  PositionRequirementV2,
} from "../src/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";

const EXAMPLES = path.join(process.cwd(), "docs/examples/position-profile");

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
};

const CASES: ReadonlyArray<ExampleCase> = [
  {
    fileName: "example-manager-sales.xls",
    expectedTitle: "Менеджер отдела продаж",
    minRequirements: 8,
  },
  {
    fileName: "Профиль_должности_Управляющий.xlsx",
    expectedTitle: "Управляющий рестораном",
    minRequirements: 8,
  },
  {
    fileName: "Профиль_должности_Шеф-повар.xlsx",
    expectedTitle: "Шеф-повар",
    minRequirements: 8,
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

async function assertRoundtrip(fileName: string, expectedTitle: string, minRequirements: number): Promise<void> {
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
  assert.ok(parsed.profile.form?.age, `${fileName}: возраст в форме бланка`);
  assert.ok(
    parsed.profile.form?.work_character || parsed.profile.form?.experience || parsed.profile.form?.competencies,
    `${fileName}: поля формы бланка`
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
  assertNoDemographicsInFit(reparsed.profile, `${fileName} roundtrip`);
}

async function main(): Promise<void> {
  for (const row of CASES) {
    await assertRoundtrip(row.fileName, row.expectedTitle, row.minRequirements);
  }
  console.log("testPositionProfileExcelRoundtrip: OK");
}

void main();
