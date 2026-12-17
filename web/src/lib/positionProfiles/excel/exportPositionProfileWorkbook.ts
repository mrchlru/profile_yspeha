import path from "node:path";

import ExcelJS from "exceljs";

import type { PositionProfileV2 } from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import {
  POSITION_PROFILE_FORM_RULES,
  POSITION_PROFILE_LABEL_COLS,
  POSITION_PROFILE_NOTE_COL,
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

const CHARS_PER_LINE = 110;
const LINE_HEIGHT = 14;
const SMALL_FONT_SIZE = 9;
/** Предел Excel для высоты строки. */
const MAX_ROW_HEIGHT = 409;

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
  // Недопустимый тип мотивации хранится стоп-фактором, но в бланке это обычная строка.
  const valueById = new Map<string, PositionProfileV2["requirements"][number]["value"]>([
    ...profile.stop_factors.map((s) => [s.id, s.value] as const),
    ...profile.requirements.map((r) => [r.id, r.value] as const),
  ]);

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
        if (text && rule.field === "competencies") {
          _writeTextBlock(sheet, rowNumber, text);
        } else if (text) {
          sheet.getCell(rowNumber, valueCol + 1).value = text;
        }
        break;
      }

      for (const rule of POSITION_PROFILE_REQUIREMENT_RULES) {
        if (!rule.test(label)) {
          continue;
        }
        if (rule.noteField) {
          // Пустая строка стирает образец пояснения из шаблона.
          sheet.getCell(rowNumber, POSITION_PROFILE_NOTE_COL + 1).value =
            form[rule.noteField] ?? "";
        }
        const value = valueById.get(rule.id);
        if (value !== undefined) {
          sheet.getCell(rowNumber, valueCol + 1).value = _formatRequirementValue(value);
        }
        break;
      }
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

/** Пишет текст в объединённое поле под подписью «Ключевые компетенции и цели». */
function _writeTextBlock(sheet: ExcelJS.Worksheet, labelRow: number, text: string): void {
  for (let row = labelRow + 1; row <= labelRow + 8; row += 1) {
    for (let col = 1; col <= 6; col += 1) {
      const cell = sheet.getCell(row, col);
      const isBlockStart =
        cell.isMerged && cell.master.address === cell.address && sheet.getCell(row, col + 5).master === cell;
      if (!isBlockStart) {
        continue;
      }
      cell.value = text;
      cell.alignment = { ...cell.alignment, wrapText: true, vertical: "top" };
      const lines = text
        .split("\n")
        .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / CHARS_PER_LINE)), 0);
      const height = lines * LINE_HEIGHT;
      sheet.getRow(row).height = Math.min(MAX_ROW_HEIGHT, height);
      if (height > MAX_ROW_HEIGHT) {
        // Одной строки мало: забираем в поле пустую строку под ним.
        let endCol = col;
        while (sheet.getCell(row, endCol + 1).master === cell) {
          endCol += 1;
        }
        sheet.unMergeCells(row, col, row, endCol);
        sheet.mergeCells(row, col, row + 1, endCol);
        sheet.getRow(row + 1).height = Math.min(MAX_ROW_HEIGHT, height - MAX_ROW_HEIGHT);
        if (height > 2 * MAX_ROW_HEIGHT) {
          cell.font = { ...cell.font, size: SMALL_FONT_SIZE };
        }
      }
      return;
    }
  }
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