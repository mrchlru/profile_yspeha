import type { ScoreCard, ScoreLevel } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";
import type {
  PositionFitRequirementResult,
  PositionFitRequirementStatus,
  PositionRequirement,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { resolveEvidenceFromScorecards } from "@/lib/employeeAssessmentReport/fit/resolveEvidenceFromScorecards";
import sharp from "sharp";

const LEVEL_RANK: Record<ScoreLevel, number> = {
  very_low: 0,
  low: 1,
  medium: 2,
  high: 3,
  very_high: 4,
  category: 2,
};

const LEVEL_SHORT_RU = ["оч. низк.", "низк.", "средн.", "выс.", "оч. выс."];

const STATUS_COLOR: Record<PositionFitRequirementStatus, string> = {
  met: "#0aac23",
  partial: "#f18a59",
  not_met: "#dc3c3d",
  unknown: "#9ca3af",
};

const STATUS_ICON: Record<PositionFitRequirementStatus, string> = {
  met: "✓",
  partial: "▲",
  not_met: "✗",
  unknown: "?",
};

export type PositionFitChartRow = {
  label: string;
  status: PositionFitRequirementStatus;
  normFrom: number;
  normTo: number;
  actual: number;
  normLabel: string;
  resultLabel: string;
};

/**
 * Строки для схемы соответствия (только оценённые требования).
 */
export function buildPositionFitChartRows(input: {
  profileRequirements: ReadonlyArray<PositionRequirement>;
  fitRequirements: ReadonlyArray<PositionFitRequirementResult>;
  scorecards: ReadonlyArray<ScoreCard>;
}): PositionFitChartRow[] {
  const reqById = new Map(input.profileRequirements.map((row) => [row.id, row]));
  const rows: PositionFitChartRow[] = [];
  for (const fitRow of input.fitRequirements) {
    if (fitRow.status === "unknown") {
      continue;
    }
    const def = reqById.get(fitRow.requirement_id);
    const evidenceId = fitRow.evidence[0] ?? def?.evidence;
    if (!evidenceId) {
      continue;
    }
    const resolved = resolveEvidenceFromScorecards(input.scorecards, evidenceId);
    const scale = resolved?.scale;
    const actual =
      scale && scale.level in LEVEL_RANK
        ? LEVEL_RANK[scale.level as ScoreLevel]
        : 2;
    const { normFrom, normTo, normLabel } = _normBand(def, scale?.level_label ?? fitRow.comment);
    rows.push({
      label: fitRow.label,
      status: fitRow.status,
      normFrom,
      normTo,
      actual,
      normLabel,
      resultLabel: fitRow.comment,
    });
  }
  return rows;
}

function _normBand(
  def: PositionRequirement | undefined,
  fallbackLabel: string
): { normFrom: number; normTo: number; normLabel: string } {
  if (!def) {
    return { normFrom: 2, normTo: 4, normLabel: fallbackLabel };
  }
  if (def.op === "level_gte" && typeof def.value === "string") {
    const start = LEVEL_RANK[def.value as ScoreLevel] ?? 2;
    return { normFrom: start, normTo: 4, normLabel: `не ниже «${def.value}»` };
  }
  if (def.op === "level_lte" && typeof def.value === "string") {
    const end = LEVEL_RANK[def.value as ScoreLevel] ?? 2;
    return { normFrom: 0, normTo: end, normLabel: `не выше «${def.value}»` };
  }
  if ((def.op === "raw_gte" || def.op === "raw_lte") && typeof def.value === "number") {
    return {
      normFrom: def.op === "raw_gte" ? 2 : 0,
      normTo: def.op === "raw_gte" ? 4 : 2,
      normLabel: `${def.op === "raw_gte" ? "≥" : "≤"} ${String(def.value)}`,
    };
  }
  return { normFrom: 2, normTo: 4, normLabel: fallbackLabel };
}

/**
 * SVG-схема соответствия (ТЗ 6.2).
 */
export function buildPositionFitRequirementsChartSvg(rows: ReadonlyArray<PositionFitChartRow>): string {
  const labelW = 200;
  const chartW = 360;
  const statusW = 120;
  const width = labelW + chartW + statusW + 24;
  const rowH = 30;
  const headerH = 36;
  const height = headerH + rows.length * rowH + 16;
  const chartX = labelW + 8;

  const axisTicks = LEVEL_SHORT_RU.map((label, index) => {
    const x = chartX + (index / 4) * chartW;
    return `<text x="${String(x)}" y="22" text-anchor="middle" font-family="Arial,sans-serif" font-size="9" fill="#64748b">${label}</text>`;
  }).join("");

  const body = rows
    .map((row, index) => {
      const y = headerH + index * rowH + 8;
      const bandX = chartX + (row.normFrom / 4) * chartW;
      const bandW = ((row.normTo - row.normFrom) / 4) * chartW;
      const dotX = chartX + (row.actual / 4) * chartW;
      return `
        <text x="4" y="${String(y + 12)}" font-family="Arial,sans-serif" font-size="10" fill="#1e293b">${_escapeXml(row.label)}</text>
        <rect x="${String(bandX)}" y="${String(y)}" width="${String(Math.max(bandW, 4))}" height="14" rx="3" fill="#b8d9f5" opacity="0.85"/>
        <circle cx="${String(dotX)}" cy="${String(y + 7)}" r="5" fill="${STATUS_COLOR[row.status]}"/>
        <text x="${String(chartX + chartW + 12)}" y="${String(y + 11)}" font-family="Arial,sans-serif" font-size="10" fill="#334155">${STATUS_ICON[row.status]} ${_escapeXml(positionFitChartStatusShort(row.status))}</text>
      `;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(width)} ${String(height)}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  ${axisTicks}
  <line x1="${String(chartX)}" y1="${String(headerH - 4)}" x2="${String(chartX + chartW)}" y2="${String(headerH - 4)}" stroke="#cbd5e1"/>
  ${body}
</svg>`;
}

/** Растрирует SVG в PNG для PDF и Word. */
export async function rasterizePositionFitChartPng(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg, "utf8")).png().toBuffer();
}

function positionFitChartStatusShort(status: PositionFitRequirementStatus): string {
  if (status === "met") {
    return "выполнено";
  }
  if (status === "partial") {
    return "частично";
  }
  if (status === "not_met") {
    return "не выполнено";
  }
  return "нет данных";
}

function _escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}