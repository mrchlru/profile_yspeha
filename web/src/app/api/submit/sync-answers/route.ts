import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { computeProfSbScoreFromStep4 } from "@/lib/profSb/computeProfSbScoreFromStep4";
import type { Step4Data } from "@/lib/step4/step4Types";

import { normalizeAccessCode } from "@/lib/access/accessCode";
import { checkAccessInviteForStartedAudit } from "@/lib/access/findActiveInvite";
import { markAccessCodeStarted } from "@/lib/access/markAccessCodeStarted";
import { isAuditAccessTestKind, TEST_KIND_SCREENING } from "@/lib/access/testKinds";
import { screeningServerLog, zodIssuesForLog } from "@/lib/logging/screeningServerLog";
import { shortSessionRef } from "@/lib/logging/screeningSessionRef";
import { prisma } from "@/lib/prisma";
import { emptyScreeningStepDefaults } from "@/lib/screening/emptyScreeningStepDefaults";
import { assertSessionWritable } from "@/lib/submission/assertSessionWritable";
import { screeningSyncAnswersBodySchema } from "@/lib/validation/screeningSyncAnswersSchema";

export const dynamic = "force-dynamic";

/**
 * Сохраняет ответы одного шага скрининга (атомарно, FOR UPDATE).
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

  const parsed = screeningSyncAnswersBodySchema.safeParse(jsonBody);
  if (!parsed.success) {
    screeningServerLog("screening_sync", "validation_failed", {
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
  if (
    invite.status === "ok" &&
    invite.testKind !== TEST_KIND_SCREENING &&
    !isAuditAccessTestKind(invite.testKind)
  ) {
    return NextResponse.json({ error: "Недействительный код доступа" }, { status: 403 });
  }
  if (invite.status === "ok") {
    await markAccessCodeStarted(payload.accessCode, invite.testKind);
  }

  const writeGuard = await assertSessionWritable({
    kind: "screening",
    sessionId: payload.sessionId,
    accessCode: payload.accessCode,
  });
  if (!writeGuard.ok) {
    return NextResponse.json(
      { error: writeGuard.error, code: writeGuard.code },
      { status: 409 }
    );
  }

  const inviteMeta = await prisma.accessInvite.findFirst({
    where: { code: normalizeAccessCode(payload.accessCode) },
    select: {
      candidateFolderKey: true,
      interviewFolderKey: true,
      candidateLastName: true,
      candidateFirstName: true,
      candidateMiddleName: true,
    },
  });

  const profileName =
    inviteMeta?.candidateLastName && inviteMeta?.candidateFirstName
      ? [inviteMeta.candidateLastName, inviteMeta.candidateFirstName, inviteMeta.candidateMiddleName]
          .filter((part) => part && part.trim().length > 0)
          .join(" ")
      : payload.profileName;

  const consentAt = payload.consentRecordedAt ? new Date(payload.consentRecordedAt) : undefined;
  const accessInviteCode = normalizeAccessCode(payload.accessCode);

  try {
    await _saveScreeningStepOnce({
      payload,
      profileName,
      consentAt,
      accessInviteCode,
      inviteMeta,
    });
    screeningServerLog("screening_sync", "step_saved", {
      sessionRef,
      step: payload.step,
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      try {
        await _saveScreeningStepOnce({
          payload,
          profileName,
          consentAt,
          accessInviteCode,
          inviteMeta,
        });
        screeningServerLog("screening_sync", "step_saved_after_race", {
          sessionRef,
          step: payload.step,
        });
      } catch (retryErr) {
        screeningServerLog("screening_sync", "step_save_failed", {
          sessionRef,
          step: payload.step,
          errorName: retryErr instanceof Error ? retryErr.name : "unknown",
        });
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
      }
    } else {
      screeningServerLog("screening_sync", "step_save_failed", {
        sessionRef,
        step: payload.step,
        errorName: err instanceof Error ? err.name : "unknown",
      });
      return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true });
}

export function GET(): NextResponse<{ error: string }> {
  return NextResponse.json({ error: "Method Not Allowed" }, { status: 405 });
}

async function _saveScreeningStepOnce(input: {
  payload: {
    sessionId: string;
    step: 1 | 2 | 3 | 4;
    stepData: unknown;
    personalDataConsent?: boolean;
  };
  profileName: string;
  consentAt: Date | undefined;
  accessInviteCode: string;
  inviteMeta: {
    candidateFolderKey: string | null;
    interviewFolderKey: string | null;
  } | null;
}): Promise<void> {
  const { payload, profileName, consentAt, accessInviteCode, inviteMeta } = input;
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT 1 FROM screening_submission WHERE session_id = ${payload.sessionId} FOR UPDATE
    `;
    const existing = await tx.screeningSubmission.findUnique({
      where: { sessionId: payload.sessionId },
      select: {
        step1Data: true,
        step2Data: true,
        step3Data: true,
        step4Data: true,
        consentRecordedAt: true,
      },
    });

    const defaults = emptyScreeningStepDefaults();
    const step1Data =
      payload.step === 1
        ? payload.stepData
        : existing?.step1Data ?? defaults.step1Data;
    const step2Data =
      payload.step === 2
        ? payload.stepData
        : existing?.step2Data ?? defaults.step2Data;
    const step3Data =
      payload.step === 3
        ? payload.stepData
        : existing?.step3Data ?? defaults.step3Data;
    const step4Data =
      payload.step === 4
        ? payload.stepData
        : existing?.step4Data ?? defaults.step4Data;

    const consentForScore = consentAt ?? existing?.consentRecordedAt ?? new Date();
    const profSbScore = computeProfSbScoreFromStep4(
      step4Data as Step4Data,
      consentForScore
    );

    if (existing === null) {
      await tx.screeningSubmission.create({
        data: {
          sessionId: payload.sessionId,
          profileName,
          personalDataConsent: payload.personalDataConsent ?? false,
          consentRecordedAt: consentForScore,
          step1Data: step1Data as Prisma.InputJsonValue,
          step2Data: step2Data as Prisma.InputJsonValue,
          step3Data: step3Data as Prisma.InputJsonValue,
          step4Data: step4Data as Prisma.InputJsonValue,
          profSbScore: profSbScore as unknown as Prisma.InputJsonValue,
          accessInviteCode,
          candidateFolderKey: inviteMeta?.candidateFolderKey ?? null,
          interviewFolderKey: inviteMeta?.interviewFolderKey ?? null,
        },
      });
    } else {
      await tx.screeningSubmission.update({
        where: { sessionId: payload.sessionId },
        data: {
          profileName,
          ...(payload.personalDataConsent !== undefined
            ? { personalDataConsent: payload.personalDataConsent }
            : {}),
          ...(consentAt !== undefined ? { consentRecordedAt: consentAt } : {}),
          step1Data: step1Data as Prisma.InputJsonValue,
          step2Data: step2Data as Prisma.InputJsonValue,
          step3Data: step3Data as Prisma.InputJsonValue,
          step4Data: step4Data as Prisma.InputJsonValue,
          profSbScore: profSbScore as unknown as Prisma.InputJsonValue,
          accessInviteCode,
          candidateFolderKey: inviteMeta?.candidateFolderKey ?? null,
          interviewFolderKey: inviteMeta?.interviewFolderKey ?? null,
        },
      });
    }
  });
}
