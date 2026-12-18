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
      status: "done",
      reportJson,
      llmMeta: llm.ok ? llm.llmMeta : undefined,
      error: null,
    });
    return { ok: true };
  } catch {
    await updatePositionFitReportAfterLlm({
      reportId: input.reportId,
      status: "done",
      reportJson: buildPositionFitReportFallback(context),
      error: null,
    });
    return { ok: true };
  }
}