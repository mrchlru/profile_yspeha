import { buildFolderAssessmentAnalysis } from "@/lib/employeeAssessmentReport/buildFolderAssessmentAnalysis";
import { computePositionFitScore } from "@/lib/employeeAssessmentReport/fit/computePositionFitScore";
import type { PositionFitScoreResult, PositionProfileV2 } from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { positionProfileV2ToV1 } from "@/lib/positionProfiles/positionProfileV2ToV1";
import { getPositionProfileVersionRecord } from "@/lib/positionProfiles/positionProfileRepository";

export type LivePositionFitScore = {
  fit: PositionFitScoreResult;
  profileV2: PositionProfileV2;
};

/**
 * Считает соответствие по текущим ScoreCard папки и версии профиля.
 */
export async function computeLivePositionFitScore(input: {
  folderKey: string;
  positionProfileVersionId: string;
}): Promise<LivePositionFitScore | null> {
  const versionRow = await getPositionProfileVersionRecord(input.positionProfileVersionId);
  if (!versionRow) {
    return null;
  }
  const analysis = await buildFolderAssessmentAnalysis(input.folderKey);
  if (!analysis) {
    return null;
  }
  return _scoreFromAnalysis({
    version: versionRow.version,
    title: versionRow.title,
    profileJson: versionRow.profileJson,
    scorecards: analysis.current,
    ruleFlags: analysis.rule_flags,
  });
}

/**
 * Считает соответствие по уже загруженному анализу папки (список отчётов).
 */
export function computeLivePositionFitScoreFromAnalysis(input: {
  version: number;
  title: string;
  profileJson: PositionProfileV2;
  scorecards: Parameters<typeof computePositionFitScore>[0]["scorecards"];
  ruleFlags: Parameters<typeof computePositionFitScore>[0]["rule_flags"];
}): LivePositionFitScore {
  return _scoreFromAnalysis(input);
}

function _scoreFromAnalysis(input: {
  version: number;
  title: string;
  profileJson: PositionProfileV2;
  scorecards: Parameters<typeof computePositionFitScore>[0]["scorecards"];
  ruleFlags: Parameters<typeof computePositionFitScore>[0]["rule_flags"];
}): LivePositionFitScore {
  const profileV2: PositionProfileV2 = {
    ...input.profileJson,
    version: input.version,
    title: input.title,
  };
  const fit = computePositionFitScore({
    profile: positionProfileV2ToV1(profileV2),
    scorecards: input.scorecards,
    rule_flags: input.ruleFlags,
  });
  return { fit, profileV2 };
}
