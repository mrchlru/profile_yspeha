/**
 * Сценарий 11 (часть): импорт примера .xls и roundtrip import → export → import.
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

const examplePath = path.join(EXAMPLES, "example-manager-sales.xls");
const parsed = parsePositionProfileWorkbook({
  data: readFileSync(examplePath),
  fileName: "example-manager-sales.xls",
});
assert.equal(parsed.ok, true, parsed.ok ? "" : parsed.error);
if (!parsed.ok) {
  process.exit(1);
}

assert.equal(parsed.title, "Менеджер отдела продаж");
assert.ok(parsed.profile.requirements.length >= 8, "распознаны доп. требования");
assert.ok(parsed.profile.form?.age, "возраст в форме бланка");
assert.ok(parsed.profile.form?.work_character || parsed.profile.form?.experience, "поля формы бланка");
assert.ok(
  parsed.profile.requirements.every((row) => row.evidence),
  "у требований есть evidence"
);
assert.ok(
  !parsed.profile.requirements.some((row) => row.label.toLowerCase().includes("возраст")),
  "возраст не попал в требования fit"
);

async function main(): Promise<void> {
  const exported = await exportPositionProfileWorkbook({
    ...parsed.profile,
    title: parsed.title,
  });
  const reparsed = parsePositionProfileWorkbook({
    data: exported,
    fileName: "roundtrip.xlsx",
  });
  assert.equal(reparsed.ok, true, reparsed.ok ? "" : reparsed.error);
  if (!reparsed.ok) {
    process.exit(1);
  }

  assert.equal(reparsed.title, parsed.title);
  assertRequirementsEqual(parsed.profile, reparsed.profile, "roundtrip");

  const iq = reparsed.profile.requirements.find((row) => row.evidence === "cfit.iq");
  assert.ok(iq && typeof iq.value === "number", "числовой порог IQ сохранён");

  console.log("testPositionProfileExcelRoundtrip: OK");
}

void main();