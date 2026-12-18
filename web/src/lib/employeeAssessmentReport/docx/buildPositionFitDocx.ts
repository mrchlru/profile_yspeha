import {
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import sharp from "sharp";

import type { PositionFitReportDocument } from "@/lib/employeeAssessmentReport/fit/assemblePositionFitReportDocument";
import { rasterizePositionFitChartPng } from "@/lib/employeeAssessmentReport/fit/positionFitRequirementsChart";
import { positionFitVerdictColorHex } from "@/lib/employeeAssessmentReport/fit/positionFitVerdictLabels";
import { sanitizeDocxPlainText } from "@/lib/admin/reportExportDocxShell";
import type { PositionFitBurnoutRow } from "@/lib/employeeAssessmentReport/fit/buildPositionFitBurnoutRows";

const FONT = "Arial";
const BODY_SIZE = 21;
const HEADING_COLOR = "1F3A5F";

/**
 * Собирает Word-отчёт о соответствии должности (ТЗ этап 6.4).
 */
export async function buildPositionFitDocx(doc: PositionFitReportDocument): Promise<Buffer> {
  const chartParagraphs: Paragraph[] = [];
  const png = await rasterizePositionFitChartPng(doc.statusCountersSvg);
  const meta = await sharp(png).metadata();
  const widthPx = 520;
  const heightPx =
    meta.width && meta.height
      ? Math.max(80, Math.round((widthPx * meta.height) / meta.width))
      : 88;
  chartParagraphs.push(
    new Paragraph({
      children: [
        new ImageRun({
          type: "png",
          data: png,
          transformation: { width: widthPx, height: heightPx },
        }),
      ],
    })
  );

  const children: Array<Paragraph | Table> = [
    _heading(`Заключение о соответствии должности`),
    _body(`Кандидат на должность «${doc.header.positionTitle}»`),
    _body(`ФИО: ${doc.header.personDisplayName}`),
    _headerMetaTable(doc),
    _body(`Соответствие: ${String(doc.fit.fit_percent ?? "—")}%`, { bold: true }),
    _body(doc.verdictLabel, { color: positionFitVerdictColorHex(doc.fit.verdict), bold: true }),
    _body(
      `${doc.ai.verdict_note}${doc.fit.final ? "" : " · Вердикт не окончательный"}`
    ),
    _body(doc.coverageLine),
    _heading("1. Итог", HeadingLevel.HEADING_2),
    _body(doc.ai.summary),
    _body("Недостатки:"),
    ...doc.ai.flaws.map((flaw) => _body(`• ${flaw.title}: ${flaw.short}`)),
    _body("Сильные стороны:"),
    ...doc.ai.strengths.map((item) => _body(`• ${item.title}: ${item.text}`)),
    ...(doc.ai.conditions.length > 0
      ? [_body("Условия назначения:"), ...doc.ai.conditions.map((line) => _body(`• ${line}`))]
      : []),
    _heading("2. Профиль должности", HeadingLevel.HEADING_2),
    _body("Направления работы по должностной инструкции", { bold: true }),
    _dutyDirectionsTable(doc),
    _body(_requirementsCompositionLine(doc)),
    ...(doc.stopFactorCatalog.length > 0
      ? [
          _body("Стоп-факторы:"),
          ...doc.stopFactorCatalog.map((label) =>
            _body(
              `• ${label}${
                doc.triggeredStopFactorLabels.includes(label) ? " (сработал)" : ""
              }`
            )
          ),
        ]
      : []),
    _heading("3. Соответствие требованиям", HeadingLevel.HEADING_2),
    ...chartParagraphs,
    ..._groupedRequirementsTables(doc),
    _heading("4. Недостатки (подробно)", HeadingLevel.HEADING_2),
    ...doc.ai.flaws.flatMap((flaw) => [
      _body(flaw.title, { bold: true }),
      _body(`Данные: ${flaw.data}`),
      _body(`Что это значит для должности: ${flaw.impact}`),
      _body(`Что делать: ${flaw.action}`),
    ]),
    _heading("5. Психологическое состояние", HeadingLevel.HEADING_2),
    _body(doc.ai.psych_state),
    ...(doc.burnoutRows.length > 0 ? [_burnoutTable(doc.burnoutRows)] : []),
    _heading("6. Мотивация и управление", HeadingLevel.HEADING_2),
    _body(doc.ai.motivation.summary),
    _body(`Работает: ${doc.ai.motivation.works}`),
    _body(`Не работает: ${doc.ai.motivation.not_works}`),
    _body(`Обязательно: ${doc.ai.motivation.must}`),
    _heading("7. Недостающие данные", HeadingLevel.HEADING_2),
    _missingTable(doc),
    _heading("8. Как рассчитан результат", HeadingLevel.HEADING_2),
    _body(doc.calculationText),
    _heading("Приложение: исходные показатели", HeadingLevel.HEADING_2),
    _body("Показатели выгорания и рисков — в разделе 5, здесь не повторяются."),
    ...doc.appendixRows.map((row) =>
      _body(`${row.label}: ${row.value} · ${row.levelLabel}`)
    ),
  ];

  const document = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1134,
              right: 1134,
              bottom: 1134,
              left: 1134,
            },
          },
        },
        children,
      },
    ],
  });
  return Buffer.from(await Packer.toBuffer(document));
}

function _requirementsCompositionLine(doc: PositionFitReportDocument): string {
  const must = doc.requirementGroups.must.length;
  const desired = doc.requirementGroups.desired.length;
  const reference = doc.requirementGroups.reference.length;
  return (
    `Состав требований: ${String(must)} обязательных, ${String(desired)} желательных` +
    (reference > 0
      ? ` и ${String(reference)} справочных (не влияют на процент). Полный список — в разделе 3.`
      : ". Полный список — в разделе 3.")
  );
}

function _headerMetaTable(doc: PositionFitReportDocument): Table {
  const rows: Array<[string, string]> = [
    ["Должность", doc.header.positionTitle],
    ["Основание", doc.header.sourceBasis],
    ["Дата тестирования", doc.header.testedAtLabel ?? "—"],
    ["Дата отчёта", doc.header.reportDateLabel],
    ["Версия профиля", `v${String(doc.header.positionVersion)}`],
  ];
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: rows.map(
      ([k, v], index) =>
        new TableRow({
          children: [
            _tableCell(k, true),
            _tableCell(v, false, index % 2 === 1 ? "F5F7FA" : undefined),
          ],
        })
    ),
  });
}

function _missingTable(doc: PositionFitReportDocument): Table {
  const header = new TableRow({
    children: ["Что не оценено", "Норма", "Что дать пройти"].map((text) =>
      _tableCell(text, true)
    ),
  });
  const body =
    doc.missingTableRows.length > 0
      ? doc.missingTableRows.map(
          (row, index) =>
            new TableRow({
              children: [
                _tableCell(row.quality, false, index % 2 === 1 ? "F5F7FA" : undefined),
                _tableCell(row.norm),
                _tableCell(row.whatToPass),
              ],
            })
        )
      : [
          new TableRow({
            children: [_tableCell("—"), _tableCell("—"), _tableCell("—")],
          }),
        ];
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [header, ...body],
  });
}

function _burnoutTable(rows: ReadonlyArray<PositionFitBurnoutRow>): Table {
  const header = new TableRow({
    children: ["Показатель", "Результат", "Уровень"].map((text) => _tableCell(text, true)),
  });
  const body = rows.map(
    (row) =>
      new TableRow({
        children: [
          _tableCell(row.label),
          _tableCell(row.value),
          _tableCell(row.levelLabel, false, row.emphasis === "alert" ? "FADBDB" : undefined),
        ],
      })
  );
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [header, ...body],
  });
}

function _dutyDirectionsTable(doc: PositionFitReportDocument): Table {
  const header = new TableRow({
    children: ["№", "Направление"].map((text) => _tableCell(text, true)),
  });
  const rows = doc.dutyDirections.map(
    (row) =>
      new TableRow({
        children: [
          _tableCell(String(row.index)),
          _tableCell(`${row.title}: ${row.items.join("; ")}`),
        ],
      })
  );
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [header, ...rows],
  });
}

function _groupedRequirementsTables(doc: PositionFitReportDocument): Array<Paragraph | Table> {
  const blocks: Array<Paragraph | Table> = [];
  const groups: Array<{
    title: string;
    rows: typeof doc.requirementGroups.must;
  }> = [
    { title: "Обязательные", rows: doc.requirementGroups.must },
    { title: "Желательные", rows: doc.requirementGroups.desired },
    { title: "Справочно", rows: doc.requirementGroups.reference },
  ];
  for (const group of groups) {
    if (group.rows.length === 0) {
      continue;
    }
    blocks.push(_body(group.title, { bold: true }));
    blocks.push(_requirementsTable(group.rows));
  }
  return blocks;
}

function _requirementsTable(
  rows: PositionFitReportDocument["requirementTableRows"]
): Table {
  const header = new TableRow({
    children: ["Требование", "Норма", "Результат", "Статус"].map((text) =>
      _tableCell(text, true)
    ),
  });
  const body = rows.map((row, index) => {
    return new TableRow({
      children: [
        _tableCell(row.label, false, index % 2 === 1 ? "F5F7FA" : undefined),
        _tableCell(row.norm),
        _tableCell(row.result),
        _tableCell(row.status, false, _statusFill(row.statusCode)),
      ],
    });
  });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [header, ...body],
  });
}

function _statusFill(status: string): string | undefined {
  if (status === "met") {
    return "E3F4E6";
  }
  if (status === "partial") {
    return "FDEBDF";
  }
  if (status === "not_met") {
    return "FADBDB";
  }
  if (status === "unknown") {
    return "EEEEEE";
  }
  return undefined;
}

function _tableCell(text: string, header = false, fill?: string): TableCell {
  return new TableCell({
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text: sanitizeDocxPlainText(text),
            font: FONT,
            size: BODY_SIZE,
            bold: header,
            color: header ? "FFFFFF" : undefined,
          }),
        ],
      }),
    ],
    shading: header ? { fill: HEADING_COLOR } : fill ? { fill } : undefined,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 1 },
      bottom: { style: BorderStyle.SINGLE, size: 1 },
      left: { style: BorderStyle.SINGLE, size: 1 },
      right: { style: BorderStyle.SINGLE, size: 1 },
    },
  });
}

function _heading(
  text: string,
  level: (typeof HeadingLevel)[keyof typeof HeadingLevel] = HeadingLevel.HEADING_1
): Paragraph {
  return new Paragraph({
    heading: level,
    children: [
      new TextRun({
        text: sanitizeDocxPlainText(text),
        font: FONT,
        size: level === HeadingLevel.HEADING_1 ? 26 : 24,
        bold: true,
        color: HEADING_COLOR,
      }),
    ],
  });
}

function _body(
  text: string,
  options?: { bold?: boolean; color?: string }
): Paragraph {
  return new Paragraph({
    spacing: { after: 80 },
    children: [
      new TextRun({
        text: sanitizeDocxPlainText(text),
        font: FONT,
        size: BODY_SIZE,
        bold: options?.bold,
        color: options?.color,
      }),
    ],
  });
}
