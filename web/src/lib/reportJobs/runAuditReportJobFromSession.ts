import { buildAuditAssesseeKey } from "@/lib/audit/auditAssesseeKey";
import { checkAccessInviteForStartedAudit } from "@/lib/access/findActiveInvite";
import {
  isTestKind,
  type TestKind,
} from "@/lib/access/testKinds";
import { runAuditSubmitReportPipeline } from "@/lib/audit/runAuditSubmitReportPipeline";
import { resolveStep4DataForAuditSubmit } from "@/lib/audit/resolveStep4DataForAuditSubmit";
import { shortSessionRef } from "@/lib/logging/screeningSessionRef";
import { prisma } from "@/lib/prisma";
import { tryClaimAuditReportStart } from "@/lib/reportJobs/tryClaimAuditReportStart";
import type { Step4Data } from "@/lib/step4/step4Types";
import type { AuditSubmitBody } from "@/lib/validation/auditSubmitSchema";

/**
 * Запускает audit-пайплайн из сохранённой сессии (воркер ReportJob / retry).
 * Возвращает true, если пайплайн отработал или отчёт уже есть.
 */
export async function runAuditReportJobFromSession(sessionId: string): Promise<boolean> {
  const row = await prisma.auditSubmission.findUnique({
    where: { sessionId },
    select: {
      sessionId: true,
      firstName: true,
      lastName: true,
      personalDataConsent: true,
      consentRecordedAt: true,
      answers: true,
      accessInviteCode: true,
      auditReport: true,
    },
  });
  if (row === null) {
    return false;
  }
  if (row.auditReport !== null && row.auditReport !== undefined) {
    return true;
  }
  if (!row.accessInviteCode) {
    throw new Error("audit_report_job_missing_access_code");
  }

  const claimed = await tryClaimAuditReportStart(sessionId);
  if (!claimed) {
    const again = await prisma.auditSubmission.findUnique({
      where: { sessionId },
      select: { auditReport: true },
    });
    return again?.auditReport !== null && again?.auditReport !== undefined;
  }

  const invite = await checkAccessInviteForStartedAudit(row.accessInviteCode);
  if (invite.status !== "ok" && invite.status !== "used") {
    throw new Error(`audit_report_job_invite_${invite.status}`);
  }

  const assessee = buildAuditAssesseeKey({
    firstName: row.firstName,
    lastName: row.lastName,
  });
  if (assessee === null) {
    throw new Error("audit_report_job_invalid_name");
  }

  const step4Data = await resolveStep4DataForAuditSubmit(sessionId, undefined);
  const submitTestKind = await _resolveSubmitTestKind(row.accessInviteCode, invite);
  const consentAt = row.consentRecordedAt ?? new Date();
  const answers =
    row.answers !== null && typeof row.answers === "object"
      ? (row.answers as AuditSubmitBody["answers"])
      : ({} as AuditSubmitBody["answers"]);

  const payload: AuditSubmitBody = {
    sessionId,
    accessCode: row.accessInviteCode,
    firstName: row.firstName,
    lastName: row.lastName,
    personalDataConsent: true,
    consentRecordedAt: consentAt.toISOString(),
    answers,
    ...(step4Data !== undefined ? { step4Data: step4Data as Step4Data } : {}),
  };

  await runAuditSubmitReportPipeline({
    payload,
    sessionRef: shortSessionRef(sessionId),
    assessee,
    invite,
    consentAt,
    submitTestKind,
    pipelineStartedAt: Date.now(),
  });
  return true;
}

async function _resolveSubmitTestKind(
  accessCode: string,
  invite: Awaited<ReturnType<typeof checkAccessInviteForStartedAudit>>
): Promise<TestKind | null> {
  if (invite.status === "ok") {
    return invite.testKind;
  }
  const row = await prisma.accessInvite.findFirst({
    where: { code: accessCode },
    select: { testKind: true },
  });
  if (row !== null && isTestKind(row.testKind)) {
    return row.testKind;
  }
  return null;
}
