import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFFont, type PDFPage, rgb } from "pdf-lib";
import { readFileSync } from "node:fs";
import path from "node:path";

import type { PositionFitReportDocument } from "@/lib/employeeAssessmentReport/fit/assemblePositionFitReportDocument";
import { rasterizePositionFitChartPng } from "@/lib/employeeAssessmentReport/fit/positionFitRequirementsChart";
import { positionFitVerdictColorHex } from "@/lib/employeeAssessmentReport/fit/positionFitVerdictLabels";
import { embedCyrillicFont, resolveReportFontsDir } from "@/lib/report/figmaReportPdfShell";

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 56;
const CONTENT_W = PAGE_W - MARGIN * 2;
const COLOR_HEADING = rgb(31 / 255, 58 / 255, 95 / 255);
const COLOR_TEXT = rgb(0.1, 0.1, 0.1);

/**
 * PDF заключения о соответствии должности (ТЗ этап 6.4).
 */
export async function generatePositionFitReportPdfBuffer(
  doc: PositionFitReportDocument
): Promise<Buffer> {
  const fontDir = resolveReportFontsDir();
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await embedCyrillicFont(pdf, readFileSync(path.join(fontDir, "NotoSans-Regular.ttf")));
  const fontBold = await embedCyrillicFont(pdf, readFileSync(path.join(fontDir, "NotoSans-Bold.ttf")));

  const writer = new FitPdfWriter(pdf, font, fontBold);
  writer.text("Заключение о соответствии должности", 16, true, COLOR_HEADING);
  writer.text(`Кандидат на должность «${doc.header.positionTitle}»`);
  writer.text(`ФИО: ${doc.header.personDisplayName}`);
  writer.text(`Должность: ${doc.header.positionTitle}`);
  writer.text(`Основание: ${doc.header.sourceBasis}`);
  writer.text(`Дата тестирования: ${doc.header.testedAtLabel ?? "—"}`);
  writer.text(`Дата отчёта: ${doc.header.reportDateLabel}`);
  writer.text(`Версия профиля: v${String(doc.header.positionVersion)}`);
  writer.gap(8);
  writer.verdictBanner({
    percentLabel:
      doc.fit.fit_percent !== null ? `${String(doc.fit.fit_percent)}%` : "—",
    verdictLabel: doc.verdictLabel,
    verdictHex: positionFitVerdictColorHex(doc.fit.verdict),
    verdictNote: doc.ai.verdict_note,
    coverageLine: doc.coverageLine,
    final: doc.fit.final,
  });
  writer.section("1. Итог");
  writer.text(doc.ai.summary);
  writer.text("Недостатки:");
  for (const flaw of doc.ai.flaws) {
    writer.text(`• ${flaw.title}: ${flaw.short}`);
  }
  if (doc.ai.strengths.length > 0) {
    writer.text("Сильные стороны:");
    for (const item of doc.ai.strengths) {
      writer.text(`• ${item.title}: ${item.text}`);
    }
  }
  if (doc.ai.conditions.length > 0) {
    writer.text("Условия назначения:");
    for (const line of doc.ai.conditions) {
      writer.text(`• ${line}`);
    }
  }
  writer.section("2. Профиль должности");
  writer.text("Направления работы по должностной инструкции:", 10, true);
  for (const row of doc.dutyDirections) {
    writer.text(`${String(row.index)}. ${row.title}: ${row.items.join("; ")}`);
  }
  writer.text(
    `Состав требований: ${String(doc.requirementGroups.must.length)} обязательных, ` +
      `${String(doc.requirementGroups.desired.length)} желательных` +
      (doc.requirementGroups.reference.length > 0
        ? ` и ${String(doc.requirementGroups.reference.length)} справочных.`
        : ".")
  );
  if (doc.stopFactorCatalog.length > 0) {
    writer.text("Стоп-факторы профиля:");
    for (const label of doc.stopFactorCatalog) {
      const hit = doc.triggeredStopFactorLabels.includes(label);
      writer.text(`• ${label}${hit ? " (сработал)" : ""}`);
    }
  }
  writer.section("3. Соответствие требованиям");
  {
    const png = await rasterizePositionFitChartPng(doc.statusCountersSvg);
    const image = await pdf.embedPng(png);
    writer.image(image, CONTENT_W);
  }
  _writeRequirementGroup(writer, "Обязательные", doc.requirementGroups.must);
  _writeRequirementGroup(writer, "Желательные", doc.requirementGroups.desired);
  _writeRequirementGroup(writer, "Справочно", doc.requirementGroups.reference);
  writer.section("4. Недостатки");
  for (const flaw of doc.ai.flaws) {
    writer.text(flaw.title, 11, true);
    writer.text(`Данные: ${flaw.data}`);
    writer.text(`Для должности: ${flaw.impact}`);
    writer.text(`Действие: ${flaw.action}`);
  }
  writer.section("5. Психологическое состояние");
  writer.text(doc.ai.psych_state);
  if (doc.burnoutRows.length > 0) {
    writer.text("Показатели выгорания и стресса:", 10, true);
    for (const row of doc.burnoutRows) {
      const color = row.emphasis === "alert" ? rgb(0.86, 0.24, 0.24) : COLOR_TEXT;
      writer.text(`${row.label}: ${row.value} (${row.levelLabel})`, 10, false, color);
    }
  }
  writer.section("6. Мотивация и управление");
  writer.text(doc.ai.motivation.summary);
  writer.text(`Работает: ${doc.ai.motivation.works}`);
  writer.text(`Не работает: ${doc.ai.motivation.not_works}`);
  writer.text(`Обязательно: ${doc.ai.motivation.must}`);
  writer.section("7. Недостающие данные");
  writer.text("Что не оценено / Норма / Что дать пройти", 10, true);
  for (const row of doc.missingTableRows) {
    writer.text(`• ${row.quality} | ${row.norm} | ${row.whatToPass}`);
  }
  if (doc.missingTableRows.length === 0) {
    writer.text("Нет незакрытых требований без данных.");
  }
  writer.section("8. Как рассчитан результат");
  writer.text(doc.calculationText);
  writer.section("Приложение");
  writer.text("Показатели выгорания и рисков — в разделе 5, здесь не повторяются.");
  for (const row of doc.appendixRows) {
    writer.text(`${row.label}: ${row.value} · ${row.levelLabel}`);
  }
  writer.footer(`${doc.header.personDisplayName} · ${doc.header.positionTitle}`);

  return Buffer.from(await pdf.save());
}

function _writeRequirementGroup(
  writer: FitPdfWriter,
  title: string,
  rows: PositionFitReportDocument["requirementTableRows"]
): void {
  if (rows.length === 0) {
    return;
  }
  writer.text(title, 10, true);
  for (const row of rows) {
    writer.text(`• ${row.label} · норма: ${row.norm} · ${row.result} — ${row.status}`);
  }
}

class FitPdfWriter {
  private page: PDFPage;
  private y: number;
  constructor(
    private readonly pdf: PDFDocument,
    private readonly font: PDFFont,
    private readonly fontBold: PDFFont
  ) {
    this.page = pdf.addPage([PAGE_W, PAGE_H]);
    this.y = PAGE_H - MARGIN;
  }

  section(title: string): void {
    this.gap(10);
    this.text(title, 12, true, COLOR_HEADING);
  }

  text(
    line: string,
    size = 10.5,
    bold = false,
    color = COLOR_TEXT
  ): void {
    const activeFont = bold ? this.fontBold : this.font;
    const wrapped = _wrapText(line, activeFont, size, CONTENT_W);
    for (const part of wrapped) {
      if (this.y < MARGIN + 24) {
        this.page = this.pdf.addPage([PAGE_W, PAGE_H]);
        this.y = PAGE_H - MARGIN;
      }
      this.page.drawText(part, { x: MARGIN, y: this.y, size, font: activeFont, color });
      this.y -= size + 4;
    }
  }

  gap(px: number): void {
    this.y -= px;
  }

  verdictBanner(input: {
    percentLabel: string;
    verdictLabel: string;
    verdictHex: string;
    verdictNote: string;
    coverageLine: string;
    final: boolean;
  }): void {
    const boxH = 72;
    if (this.y - boxH < MARGIN + 24) {
      this.page = this.pdf.addPage([PAGE_W, PAGE_H]);
      this.y = PAGE_H - MARGIN;
    }
    this.page.drawRectangle({
      x: MARGIN,
      y: this.y - boxH,
      width: CONTENT_W,
      height: boxH,
      color: rgb(0.96, 0.97, 0.99),
      borderColor: rgb(0.85, 0.88, 0.92),
      borderWidth: 0.5,
    });
    const verdictColor = _hexRgb(input.verdictHex);
    this.page.drawText(input.percentLabel, {
      x: MARGIN + 12,
      y: this.y - 36,
      size: 22,
      font: this.fontBold,
      color: COLOR_HEADING,
    });
    this.page.drawText(input.verdictLabel, {
      x: MARGIN + 120,
      y: this.y - 32,
      size: 14,
      font: this.fontBold,
      color: verdictColor,
    });
    const noteLines = _wrapText(
      `${input.verdictNote}${input.final ? "" : " · Вердикт не окончательный"}`,
      this.font,
      10,
      CONTENT_W - 130
    );
    let noteY = this.y - 48;
    for (const line of noteLines.slice(0, 2)) {
      this.page.drawText(line, {
        x: MARGIN + 120,
        y: noteY,
        size: 10,
        font: this.font,
        color: COLOR_TEXT,
      });
      noteY -= 12;
    }
    this.page.drawText(input.coverageLine, {
      x: MARGIN + 12,
      y: this.y - boxH + 10,
      size: 9,
      font: this.font,
      color: rgb(0.35, 0.4, 0.45),
    });
    this.y -= boxH + 10;
  }

  image(embedded: Awaited<ReturnType<PDFDocument["embedPng"]>>, maxWidth: number): void {
    const scale = maxWidth / embedded.width;
    const w = maxWidth;
    const h = embedded.height * scale;
    if (this.y - h < MARGIN + 24) {
      this.page = this.pdf.addPage([PAGE_W, PAGE_H]);
      this.y = PAGE_H - MARGIN;
    }
    this.page.drawImage(embedded, { x: MARGIN, y: this.y - h, width: w, height: h });
    this.y -= h + 8;
  }

  footer(note: string): void {
    const pages = this.pdf.getPages();
    const total = pages.length;
    pages.forEach((page, index) => {
      page.drawText(`Профиль успеха · ${note} · Конфиденциально`, {
        x: MARGIN,
        y: 28,
        size: 8,
        font: this.font,
        color: rgb(0.4, 0.4, 0.4),
      });
      page.drawText(`стр. ${String(index + 1)} из ${String(total)}`, {
        x: PAGE_W - MARGIN - 60,
        y: 28,
        size: 8,
        font: this.font,
        color: rgb(0.4, 0.4, 0.4),
      });
    });
  }
}

function _hexRgb(hex: string): ReturnType<typeof rgb> {
  const normalized = hex.replace("#", "");
  const r = Number.parseInt(normalized.slice(0, 2), 16) / 255;
  const g = Number.parseInt(normalized.slice(2, 4), 16) / 255;
  const b = Number.parseInt(normalized.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

function _wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current.length === 0 ? word : `${current} ${word}`;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current.length > 0) {
        lines.push(current);
      }
      current = word;
    }
  }
  if (current.length > 0) {
    lines.push(current);
  }
  return lines.length > 0 ? lines : [""];
}
