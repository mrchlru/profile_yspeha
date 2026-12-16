import { getEmployeeFolderSummaryByKey } from "@/lib/admin/buildEmployeeFolders";
import { formatAdminDateTimeShort } from "@/lib/datetime/adminDateFormat";
import { buildFolderAssessmentAnalysis } from "@/lib/employeeAssessmentReport/buildFolderAssessmentAnalysis";
import { buildPositionFitReportFallback } from "@/lib/employeeAssessmentReport/fit/buildPositionFitReportFallback";
import { buildPositionReportContext } from "@/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import { getPositionFitReportDetail } from "@/lib/employeeAssessmentReport/fit/positionFitReportRepository";
import type { PositionReportAiPayload } from "@/lib/employeeAssessmentReport/fit/positionReportAiSchema";
import { positionFitVerdictLabelRu } from "@/lib/employeeAssessmentReport/fit/positionFitVerdictLabels";
import type { PositionFitScoreResult } from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";
import { getPositionProfileVersionRecord } from "@/lib/positionProfiles/positionProfileRepository";
import { POSITION_EVIDENCE_DICTIONARY } from "@/lib/positionProfiles/positionEvidenceDictionary";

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
};

const EVIDENCE_LABEL = new Map(
  POSITION_EVIDENCE_DICTIONARY.map((row) => [row.evidence_id, row.label])
);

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
  const context = buildPositionReportContext({
    profile: profileV2,
    fit: detail.fit_score,
    scorecards: analysis?.current ?? [],
  });
  const ai = detail.report_json ?? buildPositionFitReportFallback(context);

  const testedAtLabel = folder?.lastActivityAt
    ? formatAdminDateTimeShort(folder.lastActivityAt)
    : null;

  return {
    header: {
      personDisplayName: folder?.displayName ?? "Кандидат",
      positionTitle: detail.positionTitle,
      positionVersion: detail.positionVersion,
      sourceBasis: detail.sourceFileName
        ? `Должностная инструкция: ${detail.sourceFileName}`
        : "Должностная инструкция из профиля должности",
      testedAtLabel,
      reportDateLabel: formatAdminDateTimeShort(detail.createdAt),
    },
    fit: detail.fit_score,
    ai,
    verdictLabel: positionFitVerdictLabelRu(detail.fit_score.verdict),
    scorecards: analysis?.current ?? [],
  };
}

/** Подпись качества для приложения (без method_id). */
export function positionFitAppendixScaleLabel(evidenceId: string, fallbackName: string): string {
  return EVIDENCE_LABEL.get(evidenceId) ?? fallbackName;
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