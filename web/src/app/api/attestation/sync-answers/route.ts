import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";

import { buildAuditAssesseeKey } from "@/lib/audit/auditAssesseeKey";
import { normalizeAccessCode } from "@/lib/access/accessCode";
import { checkAccessInviteForStartedAudit } from "@/lib/access/findActiveInvite";
import { isAttestationTestKind } from "@/lib/access/testKinds";
import { screeningServerLog, zodIssuesForLog } from "@/lib/logging/screeningServerLog";
import { shortSessionRef } from "@/lib/logging/screeningSessionRef";
import { prisma } from "@/lib/prisma";
import { assertSessionWritable } from "@/lib/submission/assertSessionWritable";
import { withLockedSubmission } from "@/lib/submission/withLockedSubmission";
import { attestationSyncAnswersBodySchema } from "@/lib/validation/attestationSyncAnswersSchema";

export const dynamic = "force-dynamic";

/**
 * Частичная синхронизация ответов аттестации (атомарное слияние).
 */
export async function POST(
  req: NextRequest
): Promise<NextResponse<{ ok: true } | { error: string; code?: string }>> {
  let jsonBody: unknown;
  try {
    jsonBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  const parsed = attestationSyncAnswersBodySchema.safeParse(jsonBody);
  if (!parsed.success) {
    screeningServerLog("attestation_sync", "validation_failed", {
      issues: JSON.stringify(zodIssuesForLog(parsed.error)),
    });
    return NextResponse.json({ error: "Некорректные данные" }, { status: 400 });
  }

  const payload = parsed.data;
  const sessionRef = shortSessionRef(payload.sessionId);

  const invite = await checkAccessInviteForStartedAudit(payload.accessCode);
  if (invite.status !== "ok" && invite.status !== "used") {
    return NextResponse.json({ error: "Недействительный код доступа" }, { status: 403 });
  }
  if (invite.status === "ok" && !isAttestationTestKind(invite.testKind)) {
    return NextResponse.json({ error: "Недействительный код доступа" }, { status: 403 });
  }

  const assessee = buildAuditAssesseeKey({
    firstName: payload.firstName,
    lastName: payload.lastName,
  });
  if (assessee === null) {
    return NextResponse.json({ error: "Некорректные данные" }, { status: 400 });
  }

  const writeGuard = await assertSessionWritable({
    kind: "attestation",
    sessionId: payload.sessionId,
    accessCode: payload.accessCode,
  });
  if (!writeGuard.ok) {
    return NextResponse.json(
      { error: writeGuard.error, code: writeGuard.code },
      { status: 409 }
    );
  }

  const consentAt = payload.consentRecordedAt ? new Date(payload.consentRecordedAt) : undefined;
  const accessInviteCode = normalizeAccessCode(payload.accessCode);
  const inviteMeta = await prisma.accessInvite.findFirst({
    where: { code: accessInviteCode },
    select: { candidateFolderKey: true },
  });
  const candidateFolderKey = inviteMeta?.candidateFolderKey ?? null;

  try {
    await withLockedSubmission({
      table: "attestation_submission",
      sessionId: payload.sessionId,
      run: async (tx, existing) => {
        const mergedAnswers =
          existing !== null &&
          existing.answers !== null &&
          typeof existing.answers === "object"
            ? {
                ...(existing.answers as Record<string, number | string | null>),
                ...payload.answers,
              }
            : payload.answers;
        if (existing === null) {
          await tx.attestationSubmission.create({
            data: {
              sessionId: payload.sessionId,
              assesseeKey: assessee.key,
              assesseeKeyVer: assessee.version,
              firstName: assessee.firstNameDisplay,
              lastName: assessee.lastNameDisplay,
              ...(payload.jobTitle !== undefined ? { jobTitle: payload.jobTitle.trim() } : {}),
              personalDataConsent: payload.personalDataConsent ?? false,
              consentRecordedAt: consentAt ?? new Date(),
              answers: mergedAnswers as Prisma.InputJsonValue,
              accessInviteCode,
              candidateFolderKey,
            },
          });
        } else {
          await tx.attestationSubmission.update({
            where: { sessionId: payload.sessionId },
            data: {
              assesseeKey: assessee.key,
              assesseeKeyVer: assessee.version,
              firstName: assessee.firstNameDisplay,
              lastName: assessee.lastNameDisplay,
              ...(payload.jobTitle !== undefined ? { jobTitle: payload.jobTitle.trim() } : {}),
              ...(payload.personalDataConsent !== undefined
                ? { personalDataConsent: payload.personalDataConsent }
                : {}),
              ...(consentAt !== undefined ? { consentRecordedAt: consentAt } : {}),
              answers: mergedAnswers as Prisma.InputJsonValue,
              accessInviteCode,
              ...(candidateFolderKey !== null ? { candidateFolderKey } : {}),
            },
          });
        }
      },
    });
    screeningServerLog("attestation_sync", "answers_saved", { sessionRef });
  } catch (err) {
    screeningServerLog("attestation_sync", "save_failed", {
      sessionRef,
      errorName: err instanceof Error ? err.name : "unknown",
    });
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

export function GET(): NextResponse<{ error: string }> {
  return NextResponse.json({ error: "Method Not Allowed" }, { status: 405 });
}
