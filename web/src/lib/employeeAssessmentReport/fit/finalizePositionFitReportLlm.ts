import { buildPositionFitReportFallback } from "@/lib/employeeAssessmentReport/fit/buildPositionFitReportFallback";
import { buildPositionReportContext } from "@/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import { generatePositionFitReportWithLlm } from "@/lib/employeeAssessmentReport/fit/generatePositionFitReportWithLlm";
import { updatePositionFitReportAfterLlm } from "@/lib/employeeAssessmentReport/fit/positionFitReportRepository";
import type {
  PositionFitScoreResult,
  PositionProfileV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

/**
 * Запускает ИИ-заключение и сохраняет `reportJson` (ТЗ этап 5).
 */
export async function finalizePositionFitReportLlm(input: {
  reportId: string;
  profile: PositionProfileV2;
  fit: PositionFitScoreResult;
  scorecards: ReadonlyArray<ScoreCard>;
}): Promise<{ ok: boolean; error?: string }> {
  const context = buildPositionReportContext({
    profile: input.profile,
    fit: input.fit,
    scorecards: input.scorecards,
  });

  try {
    const llm = await generatePositionFitReportWithLlm({
      profile: input.profile,
      fit: input.fit,
      scorecards: input.scorecards,
      sessionRef: input.reportId,
    });

    if (llm.ok && !llm.usedFallback) {
      await updatePositionFitReportAfterLlm({
        reportId: input.reportId,
        status: "done",
        reportJson: llm.report,
        llmMeta: llm.llmMeta,
        error: null,
      });
      return { ok: true };
    }

    const reportJson = llm.report ?? buildPositionFitReportFallback(context);
    await updatePositionFitReportAfterLlm({
      reportId: input.reportId,
      status: llm.ok ? "done" : "failed",
      reportJson,
      llmMeta: llm.ok ? llm.llmMeta : undefined,
      error: llm.ok ? null : llm.error,
    });
    return { ok: llm.ok, error: llm.ok ? undefined : llm.error };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Ошибка формирования заключения";
    await updatePositionFitReportAfterLlm({
      reportId: input.reportId,
      status: "failed",
      reportJson: buildPositionFitReportFallback(context),
      error: message,
    });
    return { ok: false, error: message };
  }
}