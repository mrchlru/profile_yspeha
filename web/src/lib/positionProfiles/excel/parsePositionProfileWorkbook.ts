import * as XLSX from "xlsx";

import type {
  PositionProfileFormBlock,
  PositionProfileV2,
  PositionRequirementV2,
  PositionStopFactorV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { parsePositionProfileCompetencies } from "@/lib/positionProfiles/excel/parsePositionProfileCompetencies";
import {
  POSITION_PROFILE_FORM_RULES,
  POSITION_PROFILE_REQUIREMENT_RULES,
  isPositionProfileSectionEnd,
  isPositionProfileTemplateNote,
  normalizePositionProfileBlankLabel,
  parsePositionProfileCategoryList,
  type PositionProfileBlankRequirementRule,
} from "@/lib/positionProfiles/excel/positionProfileBlankRules";
import {
  cellAt,
  cellText,
  workbookFirstSheetMergeEndRow,
  workbookFirstSheetToMatrix,
  type SheetCellValue,
  type SheetMatrix,
} from "@/lib/positionProfiles/excel/positionProfileWorkbookCells";
import {
  ALL_MOTIVATION_TITLES,
  toBlankCategoryTitle,
} from "@/lib/positionProfiles/positionCategoryCodes";
import {
  DERIVED_GOAL_PREFIX,
  ensureBaseStopFactors,
} from "@/lib/positionProfiles/positionProfileDefaults";
import { buildPositionProfileSlug } from "@/lib/positionProfiles/positionProfileSlug";

export type ParsePositionProfileWorkbookResult =
  | {
      ok: true;
      title: string;
      profile: PositionProfileV2;
      sourceText: string;
      /** Что в бланке пусто или не распознано — показываем администратору. */
      warnings: string[];
    }
  | { ok: false; error: string };

/** Подпись длиннее — это уже текст значения, а не подпись поля. */
const MAX_LABEL_LENGTH = 140;
const MAX_TITLE_ROWS = 12;

type Sheet = {
  matrix: SheetMatrix;
  mergeEndRow: (row: number, col: number) => number;
};
type FoundCell = { value: SheetCellValue; row: number; col: number };

/**
 * Импорт заполненного бланка .xls / .xlsx без ИИ (ТЗ 2.5.1).
 * Поля ищутся по подписям, значение — первая заполненная ячейка справа от подписи.
 */
export function parsePositionProfileWorkbook(input: {
  data: Buffer;
  fileName: string;
}): ParsePositionProfileWorkbookResult {
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(input.data, { type: "buffer", cellDates: false });
  } catch {
    return { ok: false, error: "Не удалось прочитать Excel-файл" };
  }
  const sheet: Sheet = {
    matrix: workbookFirstSheetToMatrix(workbook),
    mergeEndRow: workbookFirstSheetMergeEndRow(workbook),
  };
  if (sheet.matrix.length === 0) {
    return { ok: false, error: "Лист пустой" };
  }

  const title = _readTitle(sheet.matrix) || _titleFromFileName(input.fileName);
  if (title.length < 2) {
    return {
      ok: false,
      error: "Укажите название должности в бланке (ячейка справа от «Профиль должности»)",
    };
  }

  const form = _readForm(sheet);
  const { requirements, stopFactors, notes, emptyLabels, unknownValues } = _readRequirements(sheet);
  if (requirements.length === 0) {
    return { ok: false, error: "В бланке не найдены дополнительные требования" };
  }
  Object.assign(form, notes);

  const { goal, dutyGroups } = parsePositionProfileCompetencies(form.competencies ?? "");

  const profile = ensureBaseStopFactors({
    id: buildPositionProfileSlug(title),
    version: 1,
    title,
    goal: goal || _goalFromDuties(dutyGroups.map((group) => group.title)),
    duty_groups: dutyGroups,
    requirements,
    stop_factors: stopFactors,
    motivation_fit: _motivationFit(requirements, stopFactors),
    form,
  });

  const emptyFields = [
    ...POSITION_PROFILE_FORM_RULES.filter((rule) => !form[rule.field]).map((rule) => rule.title),
    ...emptyLabels,
  ];
  const warnings = [
    ...(emptyFields.length > 0 ? [`Не заполнено в бланке: ${emptyFields.join(", ")}`] : []),
    ...(unknownValues.length > 0 ? [`Не распознано: ${unknownValues.join("; ")}`] : []),
    ...(form.competencies && dutyGroups.length === 0
      ? ["В блоке «Ключевые компетенции и цели» не найдены обязанности"]
      : []),
  ];

  return { ok: true, title, profile, sourceText: _buildSourceText(title, form), warnings };
}

function _readTitle(matrix: SheetMatrix): string {
  for (let row = 0; row < Math.min(MAX_TITLE_ROWS, matrix.length); row += 1) {
    const cells = matrix[row] ?? [];
    const labelCol = cells.findIndex((cell) =>
      normalizePositionProfileBlankLabel(cellText(cell)).startsWith("профиль должности")
    );
    if (labelCol < 0) {
      continue;
    }
    for (let col = labelCol + 1; col < cells.length; col += 1) {
      const text = cellAt(matrix, row, col)
        .replace(/^наименование должности\s*:?\s*/i, "")
        .replace(/\s+/g, " ")
        .trim();
      if (text.length >= 2) {
        return text;
      }
    }
  }
  return "";
}

function _titleFromFileName(fileName: string): string {
  const base = fileName.replace(/\.(xls|xlsx)$/i, "");
  const part = base.split(/[/\\]/).pop() ?? base;
  return part
    .replace(/_/g, " ")
    .replace(/^(пример\s+)?(профиля?|бланк)\s+должности[\s-]*/i, "")
    .trim();
}

function _readForm(sheet: Sheet): PositionProfileFormBlock {
  const form: PositionProfileFormBlock = {};
  // Значение («Опыт работы в продажах…») само похоже на подпись, поэтому прочитанное не перечитываем.
  const used = new Set<string>();
  _forEachLabel(sheet.matrix, (label, row, col) => {
    if (used.has(_key(row, col))) {
      return;
    }
    const rule = POSITION_PROFILE_FORM_RULES.find((item) => item.test(label));
    if (!rule || form[rule.field]) {
      return;
    }
    if (rule.field === "competencies") {
      const text = _readTextBlock(sheet.matrix, row, col);
      if (text) {
        form.competencies = text;
      }
      return;
    }
    const found = _findRight(sheet, row, col, () => false);
    const text = cellText(found?.value);
    if (found && text) {
      form[rule.field] = text;
      used.add(_key(found.row, found.col));
    }
  });
  return form;
}

function _readRequirements(sheet: Sheet): {
  requirements: PositionRequirementV2[];
  stopFactors: PositionStopFactorV2[];
  notes: PositionProfileFormBlock;
  emptyLabels: string[];
  unknownValues: string[];
} {
  const requirements: PositionRequirementV2[] = [];
  const stopFactors: PositionStopFactorV2[] = [];
  const notes: PositionProfileFormBlock = {};
  const unknownValues: string[] = [];
  const filled = new Set<string>();

  _forEachLabel(sheet.matrix, (label, row, col) => {
    const rule = POSITION_PROFILE_REQUIREMENT_RULES.find((item) => item.test(label));
    if (!rule || filled.has(rule.id)) {
      return;
    }
    const found = _findRight(sheet, row, col, _isRequirementLabel);
    const parsed = _parseThreshold(rule, found?.value ?? null);
    unknownValues.push(...parsed.unknown.map((value) => `${rule.label} — «${value}»`));

    if (rule.noteField) {
      const noteCell =
        parsed.value === null
          ? found
          : _findRight(sheet, row, found?.col ?? col, _isRequirementLabel);
      const note = cellText(noteCell?.value);
      if (/\p{L}/u.test(note) && !isPositionProfileTemplateNote(note, parsed.value !== null)) {
        notes[rule.noteField] = note;
      }
    }

    if (parsed.value === null) {
      return;
    }
    filled.add(rule.id);
    if (rule.isStopFactor && Array.isArray(parsed.value)) {
      stopFactors.push({
        id: rule.id,
        label: rule.label,
        evidence: rule.evidence,
        op: "not_in",
        value: parsed.value,
      });
      return;
    }
    requirements.push({
      id: rule.id,
      label: rule.label,
      evidence: rule.evidence,
      type: rule.type,
      weight: rule.weight,
      op: rule.op,
      value: parsed.value,
    });
  });

  return {
    requirements,
    stopFactors,
    notes,
    emptyLabels: POSITION_PROFILE_REQUIREMENT_RULES.filter((rule) => !filled.has(rule.id)).map(
      (rule) => rule.label
    ),
    unknownValues,
  };
}

function _forEachLabel(
  matrix: SheetMatrix,
  visit: (label: string, row: number, col: number) => void
): void {
  matrix.forEach((cells, row) => {
    cells.forEach((cell, col) => {
      if (typeof cell !== "string") {
        return;
      }
      const label = normalizePositionProfileBlankLabel(cell);
      if (label && label.length <= MAX_LABEL_LENGTH) {
        visit(label, row, col);
      }
    });
  });
}

/** Первая заполненная ячейка справа от подписи; на соседней подписи поиск останавливается. */
function _findRight(
  sheet: Sheet,
  row: number,
  col: number,
  isStop: (value: SheetCellValue) => boolean
): FoundCell | null {
  const lastRow = sheet.mergeEndRow(row, col);
  const width = Math.max(...sheet.matrix.slice(row, lastRow + 1).map((cells) => cells.length));
  for (let c = col + 1; c < width; c += 1) {
    for (let r = row; r <= lastRow; r += 1) {
      const value = sheet.matrix[r]?.[c] ?? null;
      if (cellText(value) === "") {
        continue;
      }
      return isStop(value) ? null : { value, row: r, col: c };
    }
  }
  return null;
}

function _isRequirementLabel(value: SheetCellValue): boolean {
  if (typeof value !== "string") {
    return false;
  }
  const label = normalizePositionProfileBlankLabel(value);
  return (
    label.length <= MAX_LABEL_LENGTH &&
    POSITION_PROFILE_REQUIREMENT_RULES.some((rule) => rule.test(label))
  );
}

/** Текст под подписью «Ключевые компетенции» до блока «Дополнительные требования». */
function _readTextBlock(matrix: SheetMatrix, labelRow: number, labelCol: number): string {
  const chunks: string[] = [];
  for (let row = labelRow; row < matrix.length; row += 1) {
    const cells = matrix[row] ?? [];
    if (
      cells.some((cell) =>
        isPositionProfileSectionEnd(normalizePositionProfileBlankLabel(cellText(cell)))
      )
    ) {
      break;
    }
    cells.forEach((cell, col) => {
      const text = cellText(cell);
      if (text && !(row === labelRow && col === labelCol)) {
        chunks.push(text);
      }
    });
  }
  return chunks
    .join("\n")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function _parseThreshold(
  rule: PositionProfileBlankRequirementRule,
  raw: SheetCellValue
): { value: number | string[] | null; unknown: string[] } {
  const text = cellText(raw);
  if (!text) {
    return { value: null, unknown: [] };
  }
  if (rule.op === "in" || rule.op === "not_in") {
    const unknown: string[] = [];
    const titles: string[] = [];
    for (const part of parsePositionProfileCategoryList(text)) {
      const categoryTitle = toBlankCategoryTitle(rule.evidence, part);
      if (categoryTitle === null) {
        unknown.push(part);
      } else if (!titles.includes(categoryTitle)) {
        titles.push(categoryTitle);
      }
    }
    return { value: titles.length > 0 ? titles : null, unknown };
  }
  const match = /^(?:не (?:ниже|выше|менее|более)\s*)?[≥≤<>=]*\s*(\d+(?:[.,]\d+)?)$/i.exec(text);
  if (!match?.[1]) {
    // У шкал с пояснением справа может стоять текст пояснения — это не ошибка порога.
    return { value: null, unknown: rule.noteField ? [] : [text.slice(0, 60)] };
  }
  const num = Number(match[1].replace(",", "."));
  // «Не ниже 0» — это пустая формула шаблона, а не порог.
  return { value: rule.op === "raw_gte" && num <= 0 ? null : num, unknown: [] };
}

function _goalFromDuties(titles: ReadonlyArray<string>): string {
  return titles.length > 0 ? `${DERIVED_GOAL_PREFIX} ${titles.join("; ")}` : "";
}

/** Типы, которые бланк не назвал ни желательными, ни недопустимыми, считаются допустимыми. */
function _motivationFit(
  requirements: ReadonlyArray<PositionRequirementV2>,
  stopFactors: ReadonlyArray<PositionStopFactorV2>
): NonNullable<PositionProfileV2["motivation_fit"]> {
  const listOf = (value: PositionRequirementV2["value"]): string[] =>
    Array.isArray(value) ? value.map(String) : [];
  const preferred = listOf(requirements.find((r) => r.evidence === "gerchikov.primary")?.value);
  const undesired = listOf(stopFactors.find((s) => s.evidence === "gerchikov.primary")?.value);
  const acceptable =
    preferred.length > 0 && undesired.length > 0
      ? ALL_MOTIVATION_TITLES.filter((t) => !preferred.includes(t) && !undesired.includes(t))
      : [];
  return { preferred, acceptable, undesired };
}

/** Текст для просмотра и для ИИ: возраст, пол и семейное положение сюда не попадают. */
function _buildSourceText(title: string, form: PositionProfileFormBlock): string {
  const blocks: ReadonlyArray<readonly [string, string | undefined]> = [
    ["Образование", form.education],
    ["Опыт работы", form.experience],
    ["Подсистема", form.subsystem],
    ["Руководитель", form.manager],
    ["Подчинённые", form.subordinates],
    ["Взаимодействие с подразделениями", form.interactions],
    ["Характер труда", form.work_character],
    ["Ключевые компетенции и цели", form.competencies],
  ];
  return [
    `Должность: ${title}`,
    ...blocks.filter(([, text]) => text).map(([heading, text]) => `${heading}:\n${text ?? ""}`),
  ].join("\n\n");
}

function _key(row: number, col: number): string {
  return `${String(row)}:${String(col)}`;
}
