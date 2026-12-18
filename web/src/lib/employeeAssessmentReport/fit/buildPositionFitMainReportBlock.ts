import { buildPositionFitCoverageLine } from "@/lib/employeeAssessmentReport/fit/buildPositionFitReportSections";
import {
  positionFitRequirementStatusRu,
  positionFitVerdictColorHex,
  positionFitVerdictLabelRu,
} from "@/lib/employeeAssessmentReport/fit/positionFitVerdictLabels";
import type {
  PositionFitScoreResult,
  PositionProfileV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { qualityReportLabel } from "@/lib/employeeAssessmentReport/qualityDictionary";

export type PositionFitMainReportRequirementRow = {
  label: string;
  result: string;
  status: string;
};

export type PositionFitMainReportBlock = {
  positionTitle: string;
  percentLabel: string;
  verdictLabel: string;
  verdictHex: string;
  final: boolean;
  coverageLine: string;
  failedMustLabels: ReadonlyArray<string>;
  triggeredStopFactorLabels: ReadonlyArray<string>;
  requirementRows: ReadonlyArray<PositionFitMainReportRequirementRow>;
};

/**
 * Компактный блок оценки пригодности для основного отчёта (процент, вердикт, требования).
 */
export function buildPositionFitMainReportBlock(input: {
  fit: PositionFitScoreResult;
  profile: PositionProfileV2;
}): PositionFitMainReportBlock {
  const typeById = new Map(input.profile.requirements.map((row) => [row.id, row.type]));
  const requirementRows = input.fit.requirements
    .filter((row) => !row.reference_only)
    .map((row) => ({
      label: _requirementLabel(row.label, row.evidence[0]),
      result: row.comment,
      status: positionFitRequirementStatusRu(row.status),
    }));
  const failedMustLabels = input.fit.requirements
    .filter((row) => typeById.get(row.requirement_id) === "must" && row.status === "not_met")
    .map((row) => _requirementLabel(row.label, row.evidence[0]));
  const stopById = new Map(
    (input.profile.stop_factors ?? []).map((row) => [row.id, row.label || row.id])
  );
  return {
    positionTitle: input.profile.title,
    percentLabel:
      input.fit.fit_percent !== null ? `${String(input.fit.fit_percent)}%` : "—",
    verdictLabel: positionFitVerdictLabelRu(input.fit.verdict),
    verdictHex: positionFitVerdictColorHex(input.fit.verdict),
    final: input.fit.final,
    coverageLine: buildPositionFitCoverageLine(
      input.fit,
      input.profile.stop_factors?.length ?? 0
    ),
    failedMustLabels,
    triggeredStopFactorLabels: input.fit.stop_factors_triggered.map(
      (id) => stopById.get(id) ?? id
    ),
    requirementRows,
  };
}

function _requirementLabel(label: string, evidenceId: string | undefined): string {
  if (!evidenceId) {
    return label;
  }
  return qualityReportLabel(evidenceId, label);
}
