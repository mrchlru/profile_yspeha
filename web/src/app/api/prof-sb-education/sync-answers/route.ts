import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";

import { buildAuditAssesseeKey } from "@/lib/audit/auditAssesseeKey";
import { checkAccessInviteForStartedAudit } from "@/lib/access/findActiveInvite";
import { isProfSbEducationTestKind } from "@/lib/access/testKinds";
import { screeningServerLog, zodIssuesForLog } from "@/lib/logging/screeningServerLog";
import { shortSessionRef } from "@/lib/logging/screeningSessionRef";
import { normalizeAccessCode } from "@/lib/access/accessCode";
import { createEmptyProfSbEducationAnswers } from "@/lib/profSbEducation/profSbEducationTypes";
import { resolveProfSbEducationFolderKey } from "@/lib/profSbEducation/reconcileProfSbEducationFolderLinks";
import { prisma } from "@/lib/prisma";
import { assertSessionWritable } from "@/lib/submission/assertSessionWritable";
import { withLockedSubmission } from "@/lib/submission/withLockedSubmission";
import { profSbEducationSyncAnswersBodySchema } from "@/lib/validation/profSbEducationSyncAnswersSchema";

export const dynamic = "force-dynamic";

/**
 * Частичная синхронизация анкеты ПРОФ СБ (атомарное слияние).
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

  const parsed = profSbEducationSyncAnswersBodySchema.safeParse(jsonBody);
  if (!parsed.success) {
    screeningServerLog("prof_sb_sync", "validation_failed", {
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
  if (invite.status === "ok" && !isProfSbEducationTestKind(invite.testKind)) {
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
    kind: "prof_sb_education",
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
  const candidateFolderKey = await resolveProfSbEducationFolderKey({
    accessInviteCode: payload.accessCode,
    firstName: assessee.firstNameDisplay,
    lastName: assessee.lastNameDisplay,
  });

  try {
    await withLockedSubmission({
      table: "prof_sb_education_submission",
      sessionId: payload.sessionId,
      run: async (tx, existing) => {
        const empty = createEmptyProfSbEducationAnswers();
        const prior =
          existing !== null &&
          existing.answers !== null &&
          typeof existing.answers === "object"
            ? (existing.answers as {
                profSb?: Record<string, unknown>;
                profEducation?: Record<string, unknown>;
                source?: string;
                step4Data?: unknown;
              })
            : null;

        const mergedAnswers = {
          profSb: {
            ...(prior?.profSb ?? empty.profSb),
            ...(payload.answers.profSb ?? {}),
          },
          profEducation: {
            ...(prior?.profEducation ?? empty.profEducation),
            ...(payload.answers.profEducation ?? {}),
          },
          ...(payload.answers.source !== undefined
            ? { source: payload.answers.source }
            : prior?.source !== undefined
              ? { source: prior.source }
              : {}),
          ...(payload.answers.step4Data !== undefined
            ? { step4Data: payload.answers.step4Data }
            : prior?.step4Data !== undefined
              ? { step4Data: prior.step4Data }
              : {}),
        };

        if (existing === null) {
          await tx.profSbEducationSubmission.create({
            data: {
              sessionId: payload.sessionId,
              assesseeKey: assessee.key,
              assesseeKeyVer: assessee.version,
              firstName: assessee.firstNameDisplay,
              lastName: assessee.lastNameDisplay,
              personalDataConsent: payload.personalDataConsent ?? false,
              consentRecordedAt: consentAt ?? new Date(),
              answers: mergedAnswers as Prisma.InputJsonValue,
              accessInviteCode,
              candidateFolderKey,
            },
          });
        } else {
          await tx.profSbEducationSubmission.update({
            where: { sessionId: payload.sessionId },
            data: {
              assesseeKey: assessee.key,
              assesseeKeyVer: assessee.version,
              firstName: assessee.firstNameDisplay,
              lastName: assessee.lastNameDisplay,
              ...(payload.personalDataConsent !== undefined
                ? { personalDataConsent: payload.personalDataConsent }
                : {}),
              ...(consentAt !== undefined ? { consentRecordedAt: consentAt } : {}),
              answers: mergedAnswers as Prisma.InputJsonValue,
              accessInviteCode,
              ...(candidateFolderKey ? { candidateFolderKey } : {}),
            },
          });
        }
      },
    });
    screeningServerLog("prof_sb_sync", "answers_saved", { sessionRef });
  } catch (err) {
    screeningServerLog("prof_sb_sync", "save_failed", {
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
