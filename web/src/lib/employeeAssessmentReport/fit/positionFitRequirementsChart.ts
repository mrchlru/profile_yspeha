import type {
  PositionFitRequirementResult,
  PositionFitRequirementStatus,
  PositionRequirement,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";
import {
  buildPositionFitStatusCounters,
  type PositionFitStatusCounters,
} from "@/lib/employeeAssessmentReport/fit/buildPositionFitReportSections";
import type { PositionFitScoreResult } from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import sharp from "sharp";

const STATUS_COLOR: Record<PositionFitRequirementStatus, string> = {
  met: "#0aac23",
  partial: "#f18a59",
  not_met: "#dc3c3d",
  unknown: "#9ca3af",
};

/** @deprecated Сохранено для совместимости вызовов; качественные шкалы уровней больше не рисуем. */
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
 * Строки-заглушки (пустые): график уровней заменён полосой счётчиков.
 */
export function buildPositionFitChartRows(_input: {
  profileRequirements: ReadonlyArray<PositionRequirement>;
  fitRequirements: ReadonlyArray<PositionFitRequirementResult>;
  scorecards: ReadonlyArray<ScoreCard>;
}): PositionFitChartRow[] {
  return [];
}

/**
 * SVG-полоса счётчиков статусов раздела 3 (вместо шкалы уровней).
 */
export function buildPositionFitStatusCountersSvg(counters: PositionFitStatusCounters): string {
  const items: Array<{ key: PositionFitRequirementStatus; label: string; count: number }> = [
    { key: "met", label: "Выполнено", count: counters.met },
    { key: "partial", label: "Частично", count: counters.partial },
    { key: "not_met", label: "Не выполнено", count: counters.not_met },
    { key: "unknown", label: "Нет данных", count: counters.unknown },
  ];
  const width = 520;
  const height = 88;
  const gap = 12;
  const boxW = (width - gap * 5) / 4;
  const boxes = items
    .map((item, index) => {
      const x = gap + index * (boxW + gap);
      return `
        <rect x="${String(x)}" y="12" width="${String(boxW)}" height="64" rx="8" fill="#f8fafc" stroke="${STATUS_COLOR[item.key]}" stroke-width="1.5"/>
        <text x="${String(x + boxW / 2)}" y="40" text-anchor="middle" font-family="Arial,sans-serif" font-size="22" font-weight="700" fill="${STATUS_COLOR[item.key]}">${String(item.count)}</text>
        <text x="${String(x + boxW / 2)}" y="62" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="#334155">${item.label}</text>
      `;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(width)} ${String(height)}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  ${boxes}
</svg>`;
}

/** SVG из fit (удобный вход для PDF/Word). */
export function buildPositionFitRequirementsChartSvg(
  rows: ReadonlyArray<PositionFitChartRow>,
  fit?: PositionFitScoreResult
): string {
  if (fit) {
    return buildPositionFitStatusCountersSvg(buildPositionFitStatusCounters(fit));
  }
  const counters: PositionFitStatusCounters = {
    met: rows.filter((row) => row.status === "met").length,
    partial: rows.filter((row) => row.status === "partial").length,
    not_met: rows.filter((row) => row.status === "not_met").length,
    unknown: rows.filter((row) => row.status === "unknown").length,
    totalCounted: rows.length,
  };
  return buildPositionFitStatusCountersSvg(counters);
}

/** Растрирует SVG в PNG для PDF и Word. */
export async function rasterizePositionFitChartPng(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg, "utf8")).png().toBuffer();
}
