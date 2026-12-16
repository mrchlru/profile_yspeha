import { buildFolderAssessmentAnalysis } from "@/lib/employeeAssessmentReport/buildFolderAssessmentAnalysis";
import { finalizePositionFitReportLlm } from "@/lib/employeeAssessmentReport/fit/finalizePositionFitReportLlm";
import { getPositionFitReportDetail } from "@/lib/employeeAssessmentReport/fit/positionFitReportRepository";
import type { PositionFitScoreResult } from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { getPositionProfileVersionRecord } from "@/lib/positionProfiles/positionProfileRepository";
import { prisma } from "@/lib/prisma";

export type RegeneratePositionFitReportLlmResult =
  | { ok: true; status: string }
  | { ok: false; error: string };

/**
 * Повторно формирует заключение ИИ по сохранённому fit (кнопка «Сформировать заново»).
 */
export async function regeneratePositionFitReportLlm(
  reportId: string
): Promise<RegeneratePositionFitReportLlmResult> {
  const detail = await getPositionFitReportDetail(reportId);
  if (!detail) {
    return { ok: false, error: "Отчёт не найден" };
  }
  const versionRow = await getPositionProfileVersionRecord(detail.positionProfileVersionId);
  if (!versionRow) {
    return { ok: false, error: "Версия профиля не найдена" };
  }
  const analysis = await buildFolderAssessmentAnalysis(detail.folderKey);
  if (!analysis) {
    return { ok: false, error: "Нет данных оценки для папки" };
  }

  await prisma.positionFitReport.update({
    where: { id: reportId },
    data: { status: "computed", error: null },
  });

  const profileV2 = {
    ...versionRow.profileJson,
    version: versionRow.version,
    title: versionRow.title,
  };
  const fit = detail.fit_score as PositionFitScoreResult;
  const result = await finalizePositionFitReportLlm({
    reportId,
    profile: profileV2,
    fit,
    scorecards: analysis.current,
  });
  if (!result.ok) {
    return { ok: false, error: result.error ?? "ИИ не ответил" };
  }
  const updated = await getPositionFitReportDetail(reportId);
  return { ok: true, status: updated?.status ?? "done" };
}