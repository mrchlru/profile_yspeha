import { parseEmployeeFolderKey } from "@/lib/admin/employeeFolderKey";
import type { ReportExportTestKind } from "@/lib/admin/reportExportKinds";
import { prisma } from "@/lib/prisma";

export type FolderAnswerSessionsByKind = Partial<
  Record<ReportExportTestKind, ReadonlyArray<string>>
>;

/**
 * Собирает sessionId всех прохождений, привязанных к папке в админке.
 */
export async function collectFolderAnswerSessionIds(
  folderKey: string
): Promise<FolderAnswerSessionsByKind> {
  const parsed = parseEmployeeFolderKey(folderKey);
  if (!parsed) {
    return {};
  }

  if (parsed.kind === "audit") {
    const rows = await prisma.auditSubmission.findMany({
      where: { assesseeKey: parsed.assesseeKey },
      orderBy: { createdAt: "desc" },
      select: { sessionId: true },
    });
    const sessionIds = rows.map((row) => row.sessionId);
    if (sessionIds.length === 0) {
      return {};
    }
    return {
      audit_middle: sessionIds,
      audit_senior: sessionIds,
    };
  }

  const [
    screeningRows,
    auditRows,
    burnoutRows,
    profRows,
    specialistRows,
    attestationRows,
  ] = await Promise.all([
    prisma.screeningSubmission.findMany({
      where: { candidateFolderKey: parsed.folderKey },
      orderBy: { createdAt: "desc" },
      select: { sessionId: true },
    }),
    prisma.auditSubmission.findMany({
      where: { candidateFolderKey: parsed.folderKey },
      orderBy: { createdAt: "desc" },
      select: { sessionId: true },
    }),
    prisma.burnoutSubmission.findMany({
      where: { candidateFolderKey: parsed.folderKey },
      orderBy: { createdAt: "desc" },
      select: { sessionId: true },
    }),
    prisma.profSbEducationSubmission.findMany({
      where: { candidateFolderKey: parsed.folderKey },
      orderBy: { createdAt: "desc" },
      select: { sessionId: true },
    }),
    prisma.specialistScreeningSubmission.findMany({
      where: { candidateFolderKey: parsed.folderKey },
      orderBy: { createdAt: "desc" },
      select: { sessionId: true },
    }),
    prisma.attestationSubmission.findMany({
      where: { candidateFolderKey: parsed.folderKey },
      orderBy: { createdAt: "desc" },
      select: { sessionId: true },
    }),
  ]);

  const auditSessionIds = auditRows.map((row) => row.sessionId);
  const out: FolderAnswerSessionsByKind = {};

  const screeningIds = screeningRows.map((row) => row.sessionId);
  if (screeningIds.length > 0) {
    out.screening = screeningIds;
  }
  if (auditSessionIds.length > 0) {
    out.audit_middle = auditSessionIds;
    out.audit_senior = auditSessionIds;
  }
  const burnoutIds = burnoutRows.map((row) => row.sessionId);
  if (burnoutIds.length > 0) {
    out.burnout = burnoutIds;
  }
  const profIds = profRows.map((row) => row.sessionId);
  if (profIds.length > 0) {
    out.prof_sb_education = profIds;
  }
  const specialistIds = specialistRows.map((row) => row.sessionId);
  if (specialistIds.length > 0) {
    out.specialist_screening = specialistIds;
  }
  const attestationIds = attestationRows.map((row) => row.sessionId);
  if (attestationIds.length > 0) {
    out.attestation = attestationIds;
  }

  return out;
}