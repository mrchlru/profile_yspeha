import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFFont, type PDFPage, rgb } from "pdf-lib";
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  positionFitAppendixScaleLabel,
  type PositionFitReportDocument,
} from "@/lib/employeeAssessmentReport/fit/assemblePositionFitReportDocument";
import {
  buildPositionFitRequirementsChartSvg,
  rasterizePositionFitChartPng,
} from "@/lib/employeeAssessmentReport/fit/positionFitRequirementsChart";
import { positionFitRequirementStatusRu } from "@/lib/employeeAssessmentReport/fit/positionFitVerdictLabels";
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
  writer.text(`Основание: ${doc.header.sourceBasis}`);
  writer.text(
    `Тестирование: ${doc.header.testedAtLabel ?? "—"} · Отчёт: ${doc.header.reportDateLabel} · v${String(doc.header.positionVersion)}`
  );
  writer.gap(8);
  writer.text(`Вердикт: ${doc.verdictLabel}`, 13, true);
  writer.text(
    `${String(doc.fit.fit_percent ?? "—")}% · ${doc.ai.verdict_note}${doc.fit.final ? "" : " · Вердикт не окончательный"}`
  );
  writer.section("1. Итог");
  writer.text(doc.ai.summary);
  writer.text("Недостатки:");
  for (const flaw of doc.ai.flaws) {
    writer.text(`• ${flaw.title}: ${flaw.short}`);
  }
  writer.section("3. Соответствие требованиям");
  if (doc.chartRows.length > 0) {
    const svg = buildPositionFitRequirementsChartSvg(doc.chartRows);
    const png = await rasterizePositionFitChartPng(svg);
    const image = await pdf.embedPng(png);
    writer.image(image, CONTENT_W);
  }
  for (const row of doc.fit.requirements) {
    writer.text(
      `• ${row.label} (${row.weight >= 3 ? "обяз." : "жел."}) — ${positionFitRequirementStatusRu(row.status)}: ${row.comment}`
    );
  }
  writer.section("4. Недостатки");
  for (const flaw of doc.ai.flaws) {
    writer.text(flaw.title, 11, true);
    writer.text(`Данные: ${flaw.data}`);
    writer.text(`Для должности: ${flaw.impact}`);
    writer.text(`Действие: ${flaw.action}`);
  }
  writer.section("Приложение");
  for (const card of doc.scorecards) {
    for (const scale of card.scales) {
      writer.text(
        `${positionFitAppendixScaleLabel(scale.evidence_id, scale.name)}: ${String(scale.raw)} · ${scale.level_label}`
      );
    }
  }
  writer.footer(`${doc.header.personDisplayName} · ${doc.header.positionTitle}`);

  return Buffer.from(await pdf.save());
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