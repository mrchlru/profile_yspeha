import { Prisma } from "@/generated/prisma/client";

import { buildFolderAssessmentAnalysis } from "@/lib/employeeAssessmentReport/buildFolderAssessmentAnalysis";
import { computeLivePositionFitScoreFromAnalysis } from "@/lib/employeeAssessmentReport/fit/computeLivePositionFitScore";
import type { PositionReportAiPayload } from "@/lib/employeeAssessmentReport/fit/positionReportAiSchema";
import type {
  PositionFitScoreResult,
  PositionProfileV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { prisma } from "@/lib/prisma";

export type PositionFitReportListItem = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: string;
  positionTitle: string;
  positionVersion: number;
  fit_percent: number | null;
  verdict: string;
  final: boolean;
  hasReportText: boolean;
  error: string | null;
};

/**
 * Список сохранённых расчётов fit по папке (новые сверху).
 */
export async function listPositionFitReportsForFolder(
  folderKey: string
): Promise<PositionFitReportListItem[]> {
  const rows = await prisma.positionFitReport.findMany({
    where: { folderKey },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: {
      positionProfileVersion: {
        include: { profile: { select: { title: true } } },
      },
    },
  });
  const analysis = await buildFolderAssessmentAnalysis(folderKey);
  return rows.map((row) => {
    const stored = row.fitJson as unknown as PositionFitScoreResult;
    const fit = analysis
      ? computeLivePositionFitScoreFromAnalysis({
          version: row.positionProfileVersion.version,
          title: row.positionProfileVersion.profile.title,
          profileJson: row.positionProfileVersion.profileJson as unknown as PositionProfileV2,
          scorecards: analysis.current,
          ruleFlags: analysis.rule_flags,
        }).fit
      : stored;
    return {
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      status: row.status,
      positionTitle: row.positionProfileVersion.profile.title,
      positionVersion: row.positionProfileVersion.version,
      fit_percent: fit.fit_percent,
      verdict: fit.verdict,
      final: fit.final,
      hasReportText: row.reportJson !== null,
      error: row.error,
    };
  });
}

export async function getPositionFitReportDetail(
  reportId: string
): Promise<
  | {
      id: string;
      folderKey: string;
      createdAt: string;
      updatedAt: string;
      status: string;
      fit_score: PositionFitScoreResult;
      report_json: PositionReportAiPayload | null;
      sessionIds: string[];
      positionProfileVersionId: string;
      positionTitle: string;
      positionVersion: number;
      sourceFileName: string | null;
      error: string | null;
    }
  | null
> {
  const row = await prisma.positionFitReport.findUnique({
    where: { id: reportId },
    include: {
      positionProfileVersion: {
        include: { profile: { select: { title: true } } },
      },
    },
  });
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    folderKey: row.folderKey,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    status: row.status,
    fit_score: row.fitJson as unknown as PositionFitScoreResult,
    report_json: row.reportJson as PositionReportAiPayload | null,
    sessionIds: row.sessionIds as string[],
    positionProfileVersionId: row.positionProfileVersionId,
    positionTitle: row.positionProfileVersion.profile.title,
    positionVersion: row.positionProfileVersion.version,
    sourceFileName: row.positionProfileVersion.sourceFileName,
    error: row.error,
  };
}

/**
 * Сохраняет новый расчёт (старые не удаляются).
 */
export async function createPositionFitReport(input: {
  folderKey: string;
  sessionIds: ReadonlyArray<string>;
  positionProfileVersionId: string;
  fit_score: PositionFitScoreResult;
}): Promise<string> {
  const row = await prisma.positionFitReport.create({
    data: {
      folderKey: input.folderKey,
      sessionIds: [...input.sessionIds],
      positionProfileVersionId: input.positionProfileVersionId,
      fitJson: input.fit_score as unknown as Prisma.InputJsonValue,
      status: "computed",
    },
    select: { id: true },
  });
  return row.id;
}

/**
 * Перезаписывает сохранённый fit после пересчёта по актуальным данным папки.
 */
export async function updatePositionFitReportScore(input: {
  reportId: string;
  sessionIds: ReadonlyArray<string>;
  fit_score: PositionFitScoreResult;
}): Promise<void> {
  await prisma.positionFitReport.update({
    where: { id: input.reportId },
    data: {
      sessionIds: [...input.sessionIds],
      fitJson: input.fit_score as unknown as Prisma.InputJsonValue,
      status: "computed",
      error: null,
    },
  });
}

/**
 * Сохраняет результат ИИ и финальный статус отчёта.
 */
export async function updatePositionFitReportAfterLlm(input: {
  reportId: string;
  status: "done" | "failed";
  reportJson: unknown;
  llmMeta?: unknown;
  error?: string | null;
}): Promise<void> {
  await prisma.positionFitReport.update({
    where: { id: input.reportId },
    data: {
      status: input.status,
      reportJson: input.reportJson as Prisma.InputJsonValue,
      llmMeta: input.llmMeta as Prisma.InputJsonValue | undefined,
      error: input.error ?? null,
    },
  });
}