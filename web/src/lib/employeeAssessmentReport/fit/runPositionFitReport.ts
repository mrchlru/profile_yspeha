import { buildAuditAssesseeKey } from "@/lib/audit/auditAssesseeKey";
import { buildFolderAssessmentAnalysis } from "@/lib/employeeAssessmentReport/buildFolderAssessmentAnalysis";
import { computePositionFitScore } from "@/lib/employeeAssessmentReport/fit/computePositionFitScore";
import { buildPositionFitReportFallback } from "@/lib/employeeAssessmentReport/fit/buildPositionFitReportFallback";
import { buildPositionReportContext } from "@/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import { generatePositionFitReportWithLlm } from "@/lib/employeeAssessmentReport/fit/generatePositionFitReportWithLlm";
import {
  createPositionFitReport,
  updatePositionFitReportAfterLlm,
} from "@/lib/employeeAssessmentReport/fit/positionFitReportRepository";
import { loadFolderAssessmentSessions } from "@/lib/employeeAssessmentReport/scorecard/loadFolderAssessmentSessions";
import { positionProfileV2ToV1 } from "@/lib/positionProfiles/positionProfileV2ToV1";
import { getPositionProfileVersionRecord } from "@/lib/positionProfiles/positionProfileRepository";

export type RunPositionFitReportResult =
  | { ok: true; reportId: string; fit_percent: number | null; verdict: string; final: boolean }
  | { ok: false; error: string };

/**
 * Считает fit по папке и сохраняет `PositionFitReport` (этап 4).
 */
export async function runPositionFitReport(input: {
  folderKey: string;
  positionProfileVersionId: string;
}): Promise<RunPositionFitReportResult> {
  const versionRow = await getPositionProfileVersionRecord(input.positionProfileVersionId);
  if (!versionRow) {
    return { ok: false, error: "Версия профиля не найдена" };
  }

  const analysis = await buildFolderAssessmentAnalysis(input.folderKey);
  if (!analysis) {
    return { ok: false, error: "Нет данных оценки для папки" };
  }

  const profileV1 = positionProfileV2ToV1({
    ...versionRow.profileJson,
    version: versionRow.version,
    title: versionRow.title,
  });

  const fit_score = computePositionFitScore({
    profile: profileV1,
    scorecards: analysis.current,
    rule_flags: analysis.rule_flags,
  });

  const sessions = await loadFolderAssessmentSessions(input.folderKey);
  const sessionIds = sessions.map((s) => s.sessionId);

  const reportId = await createPositionFitReport({
    folderKey: input.folderKey,
    sessionIds,
    positionProfileVersionId: input.positionProfileVersionId,
    fit_score,
  });

  const profileV2 = {
    ...versionRow.profileJson,
    version: versionRow.version,
    title: versionRow.title,
  };
  const llm = await generatePositionFitReportWithLlm({
    profile: profileV2,
    fit: fit_score,
    scorecards: analysis.current,
    sessionRef: reportId,
  });
  if (llm.ok && !llm.usedFallback) {
    await updatePositionFitReportAfterLlm({
      reportId,
      status: "done",
      reportJson: llm.report,
      llmMeta: llm.llmMeta,
    });
  } else {
    const context = buildPositionReportContext({
      profile: profileV2,
      fit: fit_score,
      scorecards: analysis.current,
    });
    const reportJson = llm.report ?? buildPositionFitReportFallback(context);
    await updatePositionFitReportAfterLlm({
      reportId,
      status: llm.ok ? "done" : "failed",
      reportJson,
      llmMeta: llm.ok ? llm.llmMeta : undefined,
      error: llm.ok ? null : llm.error,
    });
  }

  return {
    ok: true,
    reportId,
    fit_percent: fit_score.fit_percent,
    verdict: fit_score.verdict,
    final: fit_score.final,
  };
}

/**
 * Ключ папки для fit из кода доступа и ФИО (скрининг / аудит сотрудника).
 */
export function resolveFolderKeyForPositionFit(input: {
  firstName: string;
  lastName: string;
  candidateFolderKey?: string | null;
}): string | null {
  if (input.candidateFolderKey) {
    return input.candidateFolderKey;
  }
  const assessee = buildAuditAssesseeKey({
    firstName: input.firstName,
    lastName: input.lastName,
  });
  if (!assessee) {
    return null;
  }
  return `audit:${assessee}`;
}