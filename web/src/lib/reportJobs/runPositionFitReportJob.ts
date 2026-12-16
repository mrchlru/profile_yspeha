import { runPositionFitReport } from "@/lib/employeeAssessmentReport/fit/runPositionFitReport";
import { screeningServerLog } from "@/lib/logging/screeningServerLog";

export type PositionFitJobPayload = {
  folderKey: string;
  positionProfileVersionId: string;
};

/**
 * Воркер очереди: расчёт fit по payload задания.
 */
export async function runPositionFitReportJob(payload: unknown): Promise<boolean> {
  const parsed = _parsePayload(payload);
  if (!parsed) {
    screeningServerLog("position_fit_job", "invalid_payload", {});
    return false;
  }
  const result = await runPositionFitReport(parsed);
  if (!result.ok) {
    throw new Error(result.error);
  }
  screeningServerLog("position_fit_job", "saved", {
    reportId: result.reportId,
    verdict: result.verdict,
  });
  return true;
}

function _parsePayload(payload: unknown): PositionFitJobPayload | null {
  if (typeof payload !== "object" || payload === null) {
    return null;
  }
  const raw = payload as Record<string, unknown>;
  if (typeof raw.folderKey !== "string" || typeof raw.positionProfileVersionId !== "string") {
    return null;
  }
  return {
    folderKey: raw.folderKey,
    positionProfileVersionId: raw.positionProfileVersionId,
  };
}