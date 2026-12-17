import * as XLSX from "xlsx";

export type SheetCellValue = string | number | boolean | null;
export type SheetMatrix = SheetCellValue[][];

/**
 * Матрица первого листа. Индексы всегда отсчитываются от A1: `!ref` у реальных бланков
 * начинается с B1 или B2, и отсчёт от него сдвигал все колонки.
 */
export function workbookFirstSheetToMatrix(workbook: XLSX.WorkBook): SheetMatrix {
  const name = workbook.SheetNames[0];
  const sheet = name ? workbook.Sheets[name] : undefined;
  const ref = sheet?.["!ref"];
  if (!sheet || !ref) {
    return [];
  }
  const { e: end } = XLSX.utils.decode_range(ref);
  const rows: SheetMatrix = [];
  for (let r = 0; r <= end.r; r += 1) {
    const row: SheetCellValue[] = [];
    for (let c = 0; c <= end.c; c += 1) {
      const value = sheet[XLSX.utils.encode_cell({ r, c })]?.v as unknown;
      row.push(
        typeof value === "string"
          ? value.replace(/\r\n?/g, "\n")
          : typeof value === "number" || typeof value === "boolean"
            ? value
            : null
      );
    }
    rows.push(row);
  }
  return rows;
}

export function cellText(value: SheetCellValue | undefined): string {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value).trim();
}

export function cellAt(matrix: SheetMatrix, row: number, col: number): string {
  return cellText(matrix[row]?.[col]);
}

/** Последняя строка объединённой ячейки, которая начинается в (row, col). */
export function workbookFirstSheetMergeEndRow(
  workbook: XLSX.WorkBook
): (row: number, col: number) => number {
  const name = workbook.SheetNames[0];
  const merges = (name ? workbook.Sheets[name]?.["!merges"] : undefined) ?? [];
  const endByStart = new Map(
    merges.map((m) => [`${String(m.s.r)}:${String(m.s.c)}`, m.e.r])
  );
  return (row, col) => endByStart.get(`${String(row)}:${String(col)}`) ?? row;
}
