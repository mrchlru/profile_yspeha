import path from "node:path";

import ExcelJS from "exceljs";

import type { PositionProfileV2 } from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import {
  POSITION_PROFILE_FORM_RULES,
  POSITION_PROFILE_LABEL_COLS,
  POSITION_PROFILE_REQUIREMENT_RULES,
  POSITION_PROFILE_TITLE_COL,
  POSITION_PROFILE_TITLE_ROW,
  POSITION_PROFILE_VALUE_COL,
  normalizePositionProfileBlankLabel,
} from "@/lib/positionProfiles/excel/positionProfileBlankRules";

const TEMPLATE_PATH = path.join(
  process.cwd(),
  "docs/examples/position-profile/blank-template.xlsx"
);

/**
 * Заполняет бланк Excel данными профиля (ТЗ 2.5.2).
 */
export async function exportPositionProfileWorkbook(
  profile: PositionProfileV2
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(TEMPLATE_PATH);
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new Error("Шаблон бланка не найден");
  }

  sheet.getCell(_row1(POSITION_PROFILE_TITLE_ROW), POSITION_PROFILE_TITLE_COL + 1).value =
    profile.title;

  const form = profile.form ?? {};
  const requirementsById = new Map(profile.requirements.map((r) => [r.id, r]));

  sheet.eachRow((row) => {
    const rowNumber = row.number;
    const excelRow = rowNumber - 1;
    for (const labelCol of POSITION_PROFILE_LABEL_COLS) {
      const labelRaw = _cellString(sheet, excelRow, labelCol);
      if (!labelRaw) {
        continue;
      }
      const label = normalizePositionProfileBlankLabel(labelRaw);
      const valueCol = POSITION_PROFILE_VALUE_COL[labelCol];

      for (const rule of POSITION_PROFILE_FORM_RULES) {
        if (!rule.test(label)) {
          continue;
        }
        const text = form[rule.field];
        if (text) {
          sheet.getCell(rowNumber, valueCol + 1).value = text;
        }
        break;
      }

      for (const rule of POSITION_PROFILE_REQUIREMENT_RULES) {
        if (!rule.test(label)) {
          continue;
        }
        const req = requirementsById.get(rule.id);
        if (!req) {
          continue;
        }
        sheet.getCell(rowNumber, valueCol + 1).value = _formatRequirementValue(req.value);
        break;
      }
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function _row1(zeroBasedRow: number): number {
  return zeroBasedRow + 1;
}

function _cellString(sheet: ExcelJS.Worksheet, row: number, col: number): string {
  const cell = sheet.getCell(row + 1, col + 1);
  const value = cell.value;
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "object" && "richText" in value) {
    return value.richText.map((part) => part.text).join("");
  }
  return String(value).trim();
}

function _formatRequirementValue(
  value: PositionProfileV2["requirements"][number]["value"]
): string | number {
  if (Array.isArray(value)) {
    return value.join("\n");
  }
  if (typeof value === "number") {
    return value;
  }
  return value === undefined ? "" : String(value);
}