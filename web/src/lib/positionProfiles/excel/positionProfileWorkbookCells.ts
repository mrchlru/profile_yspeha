import * as XLSX from "xlsx";

export type SheetMatrix = (string | number | boolean | null)[][];

/**
 * Строит матрицу ячеек первого листа книги.
 */
export function workbookFirstSheetToMatrix(workbook: XLSX.WorkBook): SheetMatrix {
  const name = workbook.SheetNames[0];
  if (!name) {
    return [];
  }
  const sheet = workbook.Sheets[name];
  const ref = sheet?.["!ref"];
  if (!ref) {
    return [];
  }
  const decoded = XLSX.utils.decode_range(ref);
  const rows: SheetMatrix = [];
  for (let r = decoded.s.r; r <= decoded.e.r; r += 1) {
    const row: (string | number | boolean | null)[] = [];
    for (let c = decoded.s.c; c <= decoded.e.c; c += 1) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = sheet[addr];
      row.push(cell?.v ?? null);
    }
    rows.push(row);
  }
  return rows;
}

export function cellText(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value).trim();
}

export function cellAt(matrix: SheetMatrix, row: number, col: number): string {
  const rowData = matrix[row];
  if (!rowData) {
    return "";
  }
  return cellText(rowData[col]);
}