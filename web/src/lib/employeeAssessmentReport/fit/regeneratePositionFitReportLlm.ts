import { buildFolderAssessmentAnalysis } from "@/lib/employeeAssessmentReport/buildFolderAssessmentAnalysis";
import { computePositionFitScore } from "@/lib/employeeAssessmentReport/fit/computePositionFitScore";
import { finalizePositionFitReportLlm } from "@/lib/employeeAssessmentReport/fit/finalizePositionFitReportLlm";
import { getPositionFitReportDetail } from "@/lib/employeeAssessmentReport/fit/positionFitReportRepository";
import { updatePositionFitReportScore } from "@/lib/employeeAssessmentReport/fit/positionFitReportRepository";
import { loadFolderAssessmentSessions } from "@/lib/employeeAssessmentReport/scorecard/loadFolderAssessmentSessions";
import { positionProfileV2ToV1 } from "@/lib/positionProfiles/positionProfileV2ToV1";
import { getPositionProfileVersionRecord } from "@/lib/positionProfiles/positionProfileRepository";

export type RegeneratePositionFitReportLlmResult =
  | { ok: true; status: string }
  | { ok: false; error: string };

/**
 * Пересчитывает fit по текущим данным папки и заново формирует заключение.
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

  const profileV2 = {
    ...versionRow.profileJson,
    version: versionRow.version,
    title: versionRow.title,
  };
  const profileV1 = positionProfileV2ToV1(profileV2);
  const fit = computePositionFitScore({
    profile: profileV1,
    scorecards: analysis.current,
    rule_flags: analysis.rule_flags,
  });
  const sessions = await loadFolderAssessmentSessions(detail.folderKey);
  await updatePositionFitReportScore({
    reportId,
    sessionIds: sessions.map((row) => row.sessionId),
    fit_score: fit,
  });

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
