import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFFont, type PDFPage, rgb } from "pdf-lib";
import { readFileSync } from "fs";
import path from "path";

import type { ConstructConsistencyMatrix } from "@/lib/employeeAssessmentReport/constructs/buildConstructConsistencyMatrix";
import {
  computeSummaryAxisTrafficLights,
  trafficLightLabelRu,
} from "@/lib/employeeAssessmentReport/pdf/computeSummaryAxisColors";
import type { EmployeeAssessmentAiReportV1 } from "@/lib/employeeAssessmentReport/types/aiReportTypes";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";
import { AUDIT_PDF_H, AUDIT_PDF_W } from "@/lib/report/auditPdfLayout";
import { AI_REPORT_DISCLAIMER } from "@/lib/report/reportAiSectionLayout";
import { embedCyrillicFont, resolveReportFontsDir } from "@/lib/report/figmaReportPdfShell";
import { EMPLOYEE_ASSESSMENT_PROMPT_VERSION } from "@/lib/llm/employeeAssessmentLlmConfig";

const PAGE_W = AUDIT_PDF_W;
const PAGE_H = AUDIT_PDF_H;
const MARGIN = 54;
const CONTENT_X = MARGIN;
const CONTENT_W = PAGE_W - MARGIN * 2;
const CONTENT_TOP = PAGE_H - MARGIN;
const CONTENT_BOTTOM = MARGIN + 28;

const COLOR_TEXT = rgb(0, 0, 0);
const COLOR_MUTED = rgb(0.35, 0.35, 0.35);
const COLOR_HEADING = rgb(31 / 255, 56 / 255, 100 / 255);
const COLOR_GREEN = rgb(0.1, 0.55, 0.25);
const COLOR_YELLOW = rgb(0.75, 0.55, 0.05);
const COLOR_RED = rgb(0.75, 0.15, 0.12);

export type EmployeeAssessmentPdfInput = {
  personDisplayName: string;
  reportAudience: "hr_full" | "manager_brief" | "employee_feedback";
  generatedAt: string;
  verificationStatus: "ready";
  promptVersion: string;
  modelLabel: string;
  scorecards: ReadonlyArray<ScoreCard>;
  construct_matrix: ConstructConsistencyMatrix;
  ai_report: EmployeeAssessmentAiReportV1;
};

/**
 * PDF нового ИИ-отчёта (ТЗ §6). Выпускается только при status ready.
 */
export async function generateEmployeeAssessmentReportPdfBuffer(
  input: EmployeeAssessmentPdfInput
): Promise<Buffer> {
  const fontDir = resolveReportFontsDir();
  const regBytes = readFileSync(path.join(fontDir, "NotoSans-Regular.ttf"));
  const boldBytes = readFileSync(path.join(fontDir, "NotoSans-Bold.ttf"));

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await embedCyrillicFont(doc, regBytes);
  const fontBold = await embedCyrillicFont(doc, boldBytes);

  const writer = new AssessmentPdfWriter(doc, font, fontBold);
  writer.render(input);
  writer.drawPageNumbers();

  return Buffer.from(await doc.save());
}

class AssessmentPdfWriter {
  readonly doc: PDFDocument;
  readonly font: PDFFont;
  readonly fontBold: PDFFont;
  page!: PDFPage;
  cursorY = 0;

  constructor(doc: PDFDocument, font: PDFFont, fontBold: PDFFont) {
    this.doc = doc;
    this.font = font;
    this.fontBold = fontBold;
  }

  render(input: EmployeeAssessmentPdfInput): void {
    const report = input.ai_report;
    const audience = input.reportAudience;
    this.startPage();

    this.drawParagraph("Психологический профиль (ИИ-анализ)", 15, true, COLOR_HEADING);
    this.drawGap(4);
    this.drawParagraph(input.personDisplayName, 12, true);
    this.drawParagraph(`Аудитория: ${_audienceLabel(audience)}`, 9, false, COLOR_MUTED);
    this.drawParagraph(`Сформирован: ${input.generatedAt}`, 9, false, COLOR_MUTED);
    this.drawParagraph(`Проверка: согласовано · ${input.modelLabel}`, 9, false, COLOR_MUTED);
    this.drawParagraph(`Промпт: ${input.promptVersion || EMPLOYEE_ASSESSMENT_PROMPT_VERSION}`, 9, false, COLOR_MUTED);
    this.drawGap(12);

    this.drawSectionTitle("Резюме");
    this.drawParagraph(report.summary.verdict, 10, false);
    this.drawGap(6);
    this._drawAxes(input.scorecards, report);

    if (audience !== "employee_feedback") {
      this.drawSectionTitle("Топ-риски и рекомендация");
      for (const risk of report.summary.top_risks.slice(0, 3)) {
        this.drawParagraph(`• ${risk.text}`, 10, false);
      }
      this.drawParagraph(
        `Решение: ${_recommendationRu(report.summary.recommendation)}`,
        10,
        true
      );
      if (report.summary.recommendation_conditions.length > 0) {
        for (const cond of report.summary.recommendation_conditions) {
          this.drawParagraph(`— ${cond}`, 9, false, COLOR_MUTED);
        }
      }
    } else {
      this.drawSectionTitle("Сильные стороны и развитие");
      for (const s of report.summary.top_strengths) {
        this.drawParagraph(`• ${s.text}`, 10, false);
      }
    }

    if (audience === "manager_brief") {
    this._drawManagerBrief(report);
    this._drawDisclaimer(report);
    return;
    }

    this.drawSectionTitle("Согласованность профиля");
    this._drawConstructTable(input.construct_matrix, report);

    if (audience === "hr_full") {
      this.drawSectionTitle("Конструкты — единые выводы");
      for (const c of report.constructs) {
        const status =
          c.divergence === "explained" ? "расхождение объяснено" : "согласовано";
        this.drawParagraph(`${c.construct_id} · ${status} · ${c.level}`, 10, true);
        this.drawParagraph(c.verdict, 10, false);
        if (c.explanation) {
          this.drawParagraph(c.explanation, 9, false, COLOR_MUTED);
        }
        this.drawGap(4);
      }
    }

    for (const card of input.scorecards) {
      const section = report.method_sections.find((m) => m.method_id === card.method_id);
      if (!section) {
        continue;
      }
      this.drawSectionTitle(card.method_name);
      this._drawScoreTable(card);
      this.drawParagraph(section.interpretation, 10, false);
      for (const pred of section.work_predictions.slice(0, 5)) {
        this.drawParagraph(`• ${pred}`, 9, false);
      }
      this.drawGap(6);
    }

    if (audience === "hr_full") {
      this.drawSectionTitle("Портрет");
      const portraitFields: [string, string][] = [
        ["Кто", report.portrait.who],
        ["Драйверы", report.portrait.drivers],
        ["Стиль работы", report.portrait.work_style],
        ["Коммуникация и конфликт", report.portrait.communication_conflict],
        ["Под давлением", report.portrait.under_pressure],
      ];
      for (const [title, body] of portraitFields) {
        if (!body?.trim()) {
          continue;
        }
        this.drawParagraph(title, 10, true);
        this.drawParagraph(body, 10, false);
        this.drawGap(4);
      }

      if (report.archetype_comment.length > 0) {
        this.drawSectionTitle("Архетипы");
        for (const a of report.archetype_comment) {
          this.drawParagraph(`${a.id}: ${a.explanation}`, 10, false);
        }
      }

      this.drawSectionTitle("Матрица рисков");
      for (const risk of report.risks) {
        this.drawParagraph(`${risk.risk_id} · ${risk.level}`, 10, true);
        this.drawParagraph(risk.manifestation, 10, false);
        this.drawParagraph(`Проверка: ${risk.how_to_verify}`, 9, false, COLOR_MUTED);
        this.drawGap(4);
      }
    }

    this._drawManagerBrief(report);
    this._drawDisclaimer(report);
  }

  _drawAxes(
    scorecards: ReadonlyArray<ScoreCard>,
    report: EmployeeAssessmentAiReportV1
  ): void {
    const lights = computeSummaryAxisTrafficLights(scorecards);
    const comments = new Map(report.summary.axes.map((a) => [a.axis, a.comment]));
    for (const row of lights) {
      const color =
        row.color === "green"
          ? COLOR_GREEN
          : row.color === "red"
            ? COLOR_RED
            : row.color === "yellow"
              ? COLOR_YELLOW
              : COLOR_MUTED;
      const comment = comments.get(row.axis) ?? "";
      this.drawParagraph(
        `${row.label}: ${trafficLightLabelRu(row.color)}${comment ? ` — ${comment}` : ""}`,
        9,
        false,
        color
      );
    }
    this.drawGap(8);
  }

  _drawConstructTable(
    matrix: ConstructConsistencyMatrix,
    report: EmployeeAssessmentAiReportV1
  ): void {
    const byId = new Map(report.constructs.map((c) => [c.construct_id, c]));
    for (const row of matrix.rows) {
      const verdict = byId.get(row.construct_id);
      if (!verdict) {
        continue;
      }
      const status =
        row.has_divergence && verdict.divergence === "explained"
          ? "расхождение объяснено"
          : row.has_divergence
            ? "требует проверки"
            : "согласовано";
      this.drawParagraph(
        `${row.construct_id} · ${status} · источники: ${verdict.sources.join(", ")}`,
        9,
        false
      );
      this.drawParagraph(verdict.verdict, 9, false);
      this.drawGap(3);
    }
    this.drawGap(6);
  }

  _drawScoreTable(card: ScoreCard): void {
    for (const scale of card.scales) {
      this.drawParagraph(
        `${scale.name}: ${scale.raw} (${scale.level_label})`,
        9,
        false,
        COLOR_MUTED
      );
    }
    this.drawGap(4);
  }

  _drawManagerBrief(report: EmployeeAssessmentAiReportV1): void {
    this.drawSectionTitle("Рекомендации руководителю");
    for (const item of report.manager_recommendations.motivate.slice(0, 4)) {
      this.drawParagraph(`Мотивировать: ${item}`, 9, false);
    }
    for (const item of report.manager_recommendations.avoid.slice(0, 4)) {
      this.drawParagraph(`Избегать: ${item}`, 9, false);
    }
    if (report.manager_recommendations.plan_90_days.length > 0) {
      this.drawParagraph("План 90 дней:", 10, true);
      for (const step of report.manager_recommendations.plan_90_days) {
        this.drawParagraph(
          `${step.day} дн.: ${step.checkpoint} — ${step.success_criteria}`,
          9,
          false
        );
      }
    }
    this.drawGap(8);
  }

  _drawDisclaimer(aiReport: EmployeeAssessmentAiReportV1): void {
    this.drawSectionTitle("Ограничения");
    this.drawParagraph(AI_REPORT_DISCLAIMER, 9, false, COLOR_MUTED);
    for (const line of aiReport.data_limitations) {
      this.drawParagraph(line, 9, false, COLOR_MUTED);
    }
  }

  startPage(): void {
    this.page = this.doc.addPage([PAGE_W, PAGE_H]);
    this.cursorY = CONTENT_TOP;
  }

  drawSectionTitle(title: string): void {
    this.drawGap(10);
    this.drawParagraph(title, 12, true, COLOR_HEADING);
    this.drawGap(4);
  }

  drawParagraph(
    text: string,
    size: number,
    bold: boolean,
    color: ReturnType<typeof rgb> = COLOR_TEXT
  ): void {
    const f = bold ? this.fontBold : this.font;
    const lines = _wrapLines(text, f, size, CONTENT_W);
    const lineH = size * 1.4;
    for (const line of lines) {
      this._ensureSpace(lineH);
      if (line.length === 0) {
        this.cursorY -= lineH;
        continue;
      }
      this.page.drawText(line, {
        x: CONTENT_X,
        y: this.cursorY,
        size,
        font: f,
        color,
      });
      this.cursorY -= lineH;
    }
  }

  drawGap(pt: number): void {
    this.cursorY -= pt;
  }

  _ensureSpace(minHeight: number): void {
    if (this.cursorY - minHeight >= CONTENT_BOTTOM) {
      return;
    }
    this.startPage();
  }

  drawPageNumbers(): void {
    const pages = this.doc.getPages();
    const total = pages.length;
    for (let index = 0; index < pages.length; index += 1) {
      const page = pages[index]!;
      const label = `${String(index + 1)} / ${String(total)}`;
      const size = 8;
      const width = this.font.widthOfTextAtSize(label, size);
      page.drawText(label, {
        x: PAGE_W - MARGIN - width,
        y: MARGIN / 2,
        size,
        font: this.font,
        color: COLOR_MUTED,
      });
    }
  }
}

function _audienceLabel(audience: EmployeeAssessmentPdfInput["reportAudience"]): string {
  if (audience === "manager_brief") {
    return "Кратко для руководителя";
  }
  if (audience === "employee_feedback") {
    return "Обратная связь сотруднику";
  }
  return "Полный HR";
}

function _recommendationRu(
  value: EmployeeAssessmentAiReportV1["summary"]["recommendation"]
): string {
  if (value === "recommended") {
    return "рекомендован";
  }
  if (value === "conditional") {
    return "рекомендован с условиями";
  }
  return "не рекомендован";
}

function _wrapLines(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length === 0) {
    return [""];
  }
  const words = normalized.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current.length === 0 ? word : `${current} ${word}`;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current.length > 0) {
      lines.push(current);
    }
    current = word;
  }
  if (current.length > 0) {
    lines.push(current);
  }
  return lines.length > 0 ? lines : [""];
}