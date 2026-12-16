import * as XLSX from "xlsx";

import type {
  PositionProfileV2,
  PositionRequirementV2,
  PositionStopFactorV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { ensureBaseStopFactors } from "@/lib/positionProfiles/positionProfileDefaults";
import { buildPositionProfileSlug } from "@/lib/positionProfiles/positionProfileSlug";
import {
  POSITION_PROFILE_FORM_RULES,
  POSITION_PROFILE_REQUIREMENT_RULES,
  POSITION_PROFILE_TITLE_COL,
  POSITION_PROFILE_TITLE_ROW,
  POSITION_PROFILE_VALUE_COL,
  normalizePositionProfileBlankLabel,
  parsePositionProfileCategoryList,
} from "@/lib/positionProfiles/excel/positionProfileBlankRules";
import {
  cellAt,
  workbookFirstSheetToMatrix,
  type SheetMatrix,
} from "@/lib/positionProfiles/excel/positionProfileWorkbookCells";

export type ParsePositionProfileWorkbookResult =
  | { ok: true; title: string; profile: PositionProfileV2; sourceText: string }
  | { ok: false; error: string };

/**
 * Импорт заполненного бланка .xls / .xlsx без ИИ (ТЗ 2.5.1).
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
  const matrix = workbookFirstSheetToMatrix(workbook);
  if (matrix.length === 0) {
    return { ok: false, error: "Лист пустой" };
  }

  let title =
    _readTitleFromMatrix(matrix) ||
    cellAt(matrix, POSITION_PROFILE_TITLE_ROW, POSITION_PROFILE_TITLE_COL);
  if (!title || title.toLowerCase().includes("наименование должности")) {
    title = _titleFromFileName(input.fileName);
  }
  if (title.length < 2) {
    return { ok: false, error: "Укажите название должности в бланке (ячейка справа от «Профиль должности»)" };
  }

  const form: NonNullable<PositionProfileV2["form"]> = {};
  const requirements: PositionRequirementV2[] = [];
  const extraStops: PositionStopFactorV2[] = [];
  const seenEvidence = new Set<string>();

  for (let row = 0; row < matrix.length; row += 1) {
    const colCount = matrix[row]?.length ?? 0;
    for (let labelCol = 0; labelCol < colCount; labelCol += 1) {
      const labelRaw = cellAt(matrix, row, labelCol);
      if (!labelRaw || labelRaw.length < 4) {
        continue;
      }
      const label = normalizePositionProfileBlankLabel(labelRaw);
      const valueRaw = _valueRightOfLabel(matrix, row, labelCol, label);

      for (const rule of POSITION_PROFILE_FORM_RULES) {
        if (!rule.test(label)) {
          continue;
        }
        if (rule.field === "competencies") {
          form.competencies = _readCompetenciesBlock(matrix, row);
        } else if (valueRaw !== null) {
          const text = cellTextValue(valueRaw);
          if (text) {
            form[rule.field] = text;
          }
        }
        break;
      }

      for (const rule of POSITION_PROFILE_REQUIREMENT_RULES) {
        if (!rule.test(label)) {
          continue;
        }
        if (rule.evidence && seenEvidence.has(rule.evidence) && !rule.isStopFactor) {
          continue;
        }
        const req = _requirementFromCell(rule, valueRaw);
        if (!req) {
          continue;
        }
        if (rule.isStopFactor && rule.op === "not_in" && Array.isArray(req.value)) {
          extraStops.push({
            id: rule.id,
            label: rule.label,
            evidence: rule.evidence,
            op: "not_in",
            value: req.value,
          });
          seenEvidence.add(rule.evidence);
          break;
        }
        requirements.push(req);
        if (rule.evidence) {
          seenEvidence.add(rule.evidence);
        }
        break;
      }
    }
  }

  if (requirements.length === 0) {
    return { ok: false, error: "В бланке не найдены дополнительные требования" };
  }

  const goal =
    form.competencies?.split("\n").find((line) => line.trim().length > 10)?.slice(0, 500) ??
    `Профиль должности: ${title}`;

  const dutyItems = _dutyItemsFromCompetencies(form.competencies ?? "");
  const slug = buildPositionProfileSlug(title);
  const hasDuties = dutyItems.length > 0;
  const profile = ensureBaseStopFactors({
    id: slug,
    version: 1,
    title,
    goal,
    duty_groups: hasDuties
      ? [{ id: "d_main", title: "Обязанности из бланка", items: dutyItems }]
      : [],
    requirements: requirements.map((req) =>
      hasDuties ? req : { ...req, duty_refs: undefined }
    ),
    stop_factors: [...extraStops],
    motivation_fit: { preferred: [], acceptable: [], undesired: [] },
    form,
  });

  const sourceText = [
    `Должность: ${title}`,
    "",
    form.competencies ? `Ключевые компетенции и цели:\n${form.competencies}` : "",
    form.experience ? `Опыт работы:\n${form.experience}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return { ok: true, title, profile, sourceText };
}

function _readTitleFromMatrix(matrix: SheetMatrix): string {
  for (let row = 0; row < Math.min(12, matrix.length); row += 1) {
    for (let col = 0; col < 20; col += 1) {
      const heading = normalizePositionProfileBlankLabel(cellAt(matrix, row, col));
      if (!heading.includes("профиль должности")) {
        continue;
      }
      for (let valueCol = col + 1; valueCol < 30; valueCol += 1) {
        const candidate = cellAt(matrix, row, valueCol);
        if (!candidate || candidate.toLowerCase().includes("наименование")) {
          continue;
        }
        if (candidate.length >= 2) {
          return candidate;
        }
      }
    }
  }
  return "";
}

function _titleFromFileName(fileName: string): string {
  const base = fileName.replace(/\.(xls|xlsx)$/i, "");
  const part = base.split(/[/\\]/).pop() ?? base;
  return part.replace(/^пример профиля должности[_\s-]*/i, "").trim();
}

function _readCompetenciesBlock(matrix: SheetMatrix, startRow: number): string {
  const chunks: string[] = [];
  for (let row = startRow; row < Math.min(matrix.length, startRow + 20); row += 1) {
    let rowLabel = "";
    for (let col = 0; col < 8; col += 1) {
      const part = normalizePositionProfileBlankLabel(cellAt(matrix, row, col));
      if (part) {
        rowLabel = part;
      }
    }
    if (row > startRow && rowLabel.includes("дополнительные требования")) {
      break;
    }
    for (let col = 0; col < (matrix[row]?.length ?? 0); col += 1) {
      const text = cellAt(matrix, row, col);
      if (text.length > 40) {
        chunks.push(text);
      }
    }
  }
  return chunks.join("\n").trim();
}

function _dutyItemsFromCompetencies(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.replace(/^[•\-]\s*/, "").trim())
    .filter((line) => line.length > 3)
    .slice(0, 24);
}

function _requirementFromCell(
  rule: (typeof POSITION_PROFILE_REQUIREMENT_RULES)[number],
  raw: string | number | boolean | null | undefined
): PositionRequirementV2 | null {
  if (raw === null || raw === undefined || raw === "") {
    return null;
  }
  const base = {
    id: rule.id,
    label: rule.label,
    evidence: rule.evidence,
    type: rule.type,
    weight: rule.weight,
    duty_refs: ["d_main"],
  };
  if (rule.op === "in" || rule.op === "not_in") {
    const list = parsePositionProfileCategoryList(cellTextValue(raw));
    if (list.length === 0) {
      return null;
    }
    return { ...base, op: rule.op, value: list };
  }
  const num = typeof raw === "number" ? raw : Number(String(raw).replace(",", "."));
  if (!Number.isNaN(num)) {
    return { ...base, op: rule.op, value: num };
  }
  return null;
}

function cellTextValue(raw: string | number | boolean | null | undefined): string {
  if (raw === null || raw === undefined) {
    return "";
  }
  return String(raw).trim();
}

/**
 * Значение справа от подписи: сначала фиксированный столбец бланка, иначе поиск по строке.
 */
function _valueRightOfLabel(
  matrix: SheetMatrix,
  row: number,
  labelCol: number,
  label: string
): string | number | boolean | null {
  const fixedCol =
    labelCol <= 5
      ? POSITION_PROFILE_VALUE_COL[2]
      : labelCol <= 22
        ? POSITION_PROFILE_VALUE_COL[20]
        : null;
  if (fixedCol !== null) {
    const fixed = matrix[row]?.[fixedCol];
    if (fixed !== null && fixed !== undefined && fixed !== "") {
      return fixed;
    }
  }
  const rowData = matrix[row] ?? [];
  for (let col = labelCol + 1; col < rowData.length; col += 1) {
    const value = rowData[col];
    if (value === null || value === undefined || value === "") {
      continue;
    }
    if (typeof value === "number") {
      return value;
    }
    const text = String(value).trim();
    if (text.length >= 120) {
      continue;
    }
    const norm = normalizePositionProfileBlankLabel(text);
    if (
      POSITION_PROFILE_REQUIREMENT_RULES.some((rule) => rule.test(norm)) ||
      POSITION_PROFILE_FORM_RULES.some((rule) => rule.test(norm))
    ) {
      continue;
    }
    if (text.length >= 1) {
      return value;
    }
  }
  void label;
  return null;
}