import { getEmployeeFolderSummaryByKey } from "@/lib/admin/buildEmployeeFolders";
import { formatReportDateTimeNumeric } from "@/lib/datetime/adminDateFormat";
import { buildFolderAssessmentAnalysis } from "@/lib/employeeAssessmentReport/buildFolderAssessmentAnalysis";
import { buildPositionFitReportFallback } from "@/lib/employeeAssessmentReport/fit/buildPositionFitReportFallback";
import { buildPositionReportContext } from "@/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import { computePositionFitScore } from "@/lib/employeeAssessmentReport/fit/computePositionFitScore";
import { getPositionFitReportDetail } from "@/lib/employeeAssessmentReport/fit/positionFitReportRepository";
import type { PositionReportAiPayload } from "@/lib/employeeAssessmentReport/fit/positionReportAiSchema";
import {
  buildPositionFitStatusCountersSvg,
  type PositionFitChartRow,
} from "@/lib/employeeAssessmentReport/fit/positionFitRequirementsChart";
import {
  buildPositionFitBurnoutRows,
  type PositionFitBurnoutRow,
} from "@/lib/employeeAssessmentReport/fit/buildPositionFitBurnoutRows";
import {
  buildPositionFitCalculationText,
  buildPositionFitCoverageLine,
  buildPositionFitDutyDirections,
  buildPositionFitStatusCounters,
  buildPositionFitStopFactorLines,
  type PositionFitDutyDirectionRow,
  type PositionFitStatusCounters,
} from "@/lib/employeeAssessmentReport/fit/buildPositionFitReportSections";
import { positionFitVerdictLabelRu } from "@/lib/employeeAssessmentReport/fit/positionFitVerdictLabels";
import type { PositionFitScoreResult } from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { qualityReportLabel } from "@/lib/employeeAssessmentReport/qualityDictionary";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";
import { positionProfileV2ToV1 } from "@/lib/positionProfiles/positionProfileV2ToV1";
import { getPositionProfileVersionRecord } from "@/lib/positionProfiles/positionProfileRepository";

export type PositionFitRequirementTableRow = {
  id: string;
  label: string;
  type: string;
  typeCode: "must" | "desired" | "reference";
  weight: number;
  norm: string;
  result: string;
  status: string;
  statusCode: string;
};

export type PositionFitMissingTableRow = {
  quality: string;
  norm: string;
  whatToPass: string;
};

export type PositionFitAppendixRow = {
  label: string;
  value: string;
  levelLabel: string;
};

export type PositionFitReportDocument = {
  header: {
    personDisplayName: string;
    positionTitle: string;
    positionVersion: number;
    sourceBasis: string;
    testedAtLabel: string | null;
    reportDateLabel: string;
  };
  fit: PositionFitScoreResult;
  ai: PositionReportAiPayload;
  verdictLabel: string;
  scorecards: ReadonlyArray<ScoreCard>;
  /** @deprecated График уровней заменён полосой счётчиков. */
  chartRows: ReadonlyArray<PositionFitChartRow>;
  statusCounters: PositionFitStatusCounters;
  statusCountersSvg: string;
  requirementTableRows: ReadonlyArray<PositionFitRequirementTableRow>;
  requirementGroups: {
    must: ReadonlyArray<PositionFitRequirementTableRow>;
    desired: ReadonlyArray<PositionFitRequirementTableRow>;
    reference: ReadonlyArray<PositionFitRequirementTableRow>;
  };
  coverageLine: string;
  calculationText: string;
  dutyDirections: ReadonlyArray<PositionFitDutyDirectionRow>;
  stopFactorCatalog: ReadonlyArray<string>;
  triggeredStopFactorLabels: ReadonlyArray<string>;
  burnoutRows: ReadonlyArray<PositionFitBurnoutRow>;
  missingTableRows: ReadonlyArray<PositionFitMissingTableRow>;
  appendixRows: ReadonlyArray<PositionFitAppendixRow>;
};

const APPENDIX_SKIP_EVIDENCE = new Set([
  "rukavishnikov.PI",
  "rukavishnikov.LO",
  "rukavishnikov.PM",
  "rukavishnikov.IPV",
  "rukavishnikov.IZR",
  "maslach.EE",
  "maslach.DP",
  "maslach.PA",
  "stress.resilience",
  "sect.max",
  "risk.propensity",
]);

/**
 * Собирает единый JSON отчёта для экрана, PDF и Word (ТЗ этап 6).
 */
export async function loadPositionFitReportDocument(
  reportId: string
): Promise<PositionFitReportDocument | null> {
  const detail = await getPositionFitReportDetail(reportId);
  if (!detail) {
    return null;
  }
  const versionRow = await getPositionProfileVersionRecord(detail.positionProfileVersionId);
  if (!versionRow) {
    return null;
  }
  const folder = await getEmployeeFolderSummaryByKey(detail.folderKey);
  const analysis = await buildFolderAssessmentAnalysis(detail.folderKey);
  const profileV2 = {
    ...versionRow.profileJson,
    version: versionRow.version,
    title: versionRow.title,
  };
  const scorecards = analysis?.current ?? [];
  const fit = analysis
    ? computePositionFitScore({
        profile: positionProfileV2ToV1(profileV2),
        scorecards,
        rule_flags: analysis.rule_flags,
      })
    : detail.fit_score;
  const context = buildPositionReportContext({
    profile: profileV2,
    fit,
    scorecards,
  });
  const storedAi = detail.report_json;
  const ai =
    storedAi && _storedAiMatchesLiveFit(storedAi, fit.fit_percent, fit.verdict)
      ? storedAi
      : buildPositionFitReportFallback(context);
  const statusCounters = buildPositionFitStatusCounters(fit);
  const requirementTableRows = _buildRequirementTableRows(context, fit, profileV2);
  const burnoutRows = buildPositionFitBurnoutRows(scorecards);
  const testedAtLabel = folder?.lastActivityAt
    ? formatReportDateTimeNumeric(folder.lastActivityAt)
    : null;

  return {
    header: {
      personDisplayName: folder?.displayName ?? "Кандидат",
      positionTitle: detail.positionTitle,
      positionVersion: detail.positionVersion,
      sourceBasis: _sourceBasisLabel({
        positionTitle: detail.positionTitle,
        sourceFileName: detail.sourceFileName,
        version: detail.positionVersion,
      }),
      testedAtLabel,
      reportDateLabel: formatReportDateTimeNumeric(detail.updatedAt),
    },
    fit,
    ai,
    verdictLabel: positionFitVerdictLabelRu(fit.verdict),
    scorecards,
    chartRows: [],
    statusCounters,
    statusCountersSvg: buildPositionFitStatusCountersSvg(statusCounters),
    requirementTableRows,
    requirementGroups: {
      must: requirementTableRows.filter((row) => row.typeCode === "must"),
      desired: requirementTableRows.filter((row) => row.typeCode === "desired"),
      reference: requirementTableRows.filter((row) => row.typeCode === "reference"),
    },
    coverageLine: buildPositionFitCoverageLine(
      fit,
      profileV2.stop_factors?.length ?? 0
    ),
    calculationText: buildPositionFitCalculationText(fit),
    dutyDirections: buildPositionFitDutyDirections(profileV2),
    stopFactorCatalog: buildPositionFitStopFactorLines(profileV2),
    triggeredStopFactorLabels: fit.stop_factors_triggered.map(
      (id) =>
        profileV2.stop_factors?.find((row) => row.id === id)?.label ?? id
    ),
    burnoutRows,
    missingTableRows: _buildMissingTableRows(ai, context),
    appendixRows: _buildAppendixRows(scorecards, burnoutRows),
  };
}

/** Подпись качества для приложения (без method_id). */
export function positionFitAppendixScaleLabel(evidenceId: string, fallbackName: string): string {
  return qualityReportLabel(evidenceId, fallbackName);
}

/** Имя файла выгрузки по ТЗ 6.4. */
export function buildPositionFitExportFileName(input: {
  personDisplayName: string;
  positionTitle: string;
  reportDateIso: string;
  extension: "pdf" | "docx";
}): string {
  const date = new Date(input.reportDateIso);
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = String(date.getFullYear());
  const safePerson = input.personDisplayName.replace(/[^\p{L}\d _-]+/gu, "").trim() || "Кандидат";
  const safePosition = input.positionTitle.replace(/[^\p{L}\d _-]+/gu, "").trim() || "должность";
  const base = `${safePerson}_соответствие_${safePosition}_${dd}.${mm}.${yyyy}`;
  return `${base}.${input.extension}`;
}

function _storedAiMatchesLiveFit(
  ai: PositionReportAiPayload,
  fitPercent: number | null,
  verdict: string
): boolean {
  const blob = `${ai.summary} ${ai.verdict_note}`.toLowerCase();
  if (fitPercent !== null) {
    const percents = [...blob.matchAll(/(\d+)\s*%/g)].map((match) => Number(match[1]));
    if (percents.length > 0 && !percents.includes(fitPercent)) {
      return false;
    }
  }
  if (blob.includes("мало данных") && verdict !== "insufficient_data") {
    return false;
  }
  if (blob.includes("не подходит") && verdict !== "does_not_fit") {
    return false;
  }
  return true;
}

function _sourceBasisLabel(input: {
  positionTitle: string;
  sourceFileName: string | null;
  version: number;
}): string {
  const title = input.positionTitle.trim() || "должность";
  if (input.sourceFileName) {
    return `Профиль должности «${title}» (бланк Excel), версия ${String(input.version)}`;
  }
  return `Профиль должности «${title}», версия ${String(input.version)}`;
}

function _buildRequirementTableRows(
  context: ReturnType<typeof buildPositionReportContext>,
  fit: PositionFitScoreResult,
  profileV2: { requirements: ReadonlyArray<{ id: string; type?: string }> }
): PositionFitRequirementTableRow[] {
  const typeById = new Map(profileV2.requirements.map((row) => [row.id, row.type ?? "desired"]));
  const fitById = new Map(fit.requirements.map((row) => [row.requirement_id, row]));
  const rows: PositionFitRequirementTableRow[] = context.requirements.map((row) => {
    const fitRow = fitById.get(row.id);
    const typeCode =
      fitRow?.reference_only
        ? "reference"
        : typeById.get(row.id) === "must"
          ? "must"
          : "desired";
    return {
      id: row.id,
      label: row.quality,
      type:
        typeCode === "must"
          ? "обязательное"
          : typeCode === "reference"
            ? "справочно"
            : "желательное",
      typeCode,
      weight: row.weight,
      norm: row.norm,
      result: row.result,
      status: row.status,
      statusCode: fitRow?.status ?? "unknown",
    };
  });
  for (const fitRow of fit.requirements) {
    if (!fitRow.reference_only) {
      continue;
    }
    if (rows.some((row) => row.id === fitRow.requirement_id)) {
      continue;
    }
    rows.push({
      id: fitRow.requirement_id,
      label: fitRow.label,
      type: "справочно",
      typeCode: "reference",
      weight: fitRow.weight,
      norm: "—",
      result: fitRow.comment,
      status: "справочно",
      statusCode: fitRow.status,
    });
  }
  return rows;
}

function _buildMissingTableRows(
  ai: PositionReportAiPayload,
  context: ReturnType<typeof buildPositionReportContext>
): PositionFitMissingTableRow[] {
  const byId = new Map(context.missing.map((row) => [row.requirement_id, row]));
  const reqById = new Map(context.requirements.map((row) => [row.id, row]));
  return ai.missing.map((row) => {
    const hint = byId.get(row.requirement_id);
    const req = reqById.get(row.requirement_id);
    return {
      quality: hint?.quality ?? req?.quality ?? row.requirement_id,
      norm: req?.norm ?? hint?.recommendation ?? "—",
      whatToPass: row.what_to_pass,
    };
  });
}

function _buildAppendixRows(
  scorecards: ReadonlyArray<ScoreCard>,
  burnoutRows: ReadonlyArray<PositionFitBurnoutRow>
): PositionFitAppendixRow[] {
  const burnoutLabels = new Set(burnoutRows.map((row) => row.label.toLowerCase()));
  const rows: PositionFitAppendixRow[] = [];
  const seen = new Set<string>();
  for (const card of scorecards) {
    for (const scale of card.scales) {
      if (APPENDIX_SKIP_EVIDENCE.has(scale.evidence_id)) {
        continue;
      }
      const label = positionFitAppendixScaleLabel(scale.evidence_id, scale.name);
      const key = label.toLowerCase();
      if (burnoutLabels.has(key) || seen.has(key)) {
        continue;
      }
      seen.add(key);
      rows.push({
        label,
        value: String(scale.raw),
        levelLabel: scale.level_label,
      });
    }
  }
  return rows;
}
