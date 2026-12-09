import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";

import { buildAuditAssesseeKey } from "@/lib/audit/auditAssesseeKey";
import { normalizeAccessCode } from "@/lib/access/accessCode";
import { checkAccessInviteForStartedAudit } from "@/lib/access/findActiveInvite";
import { markAccessCodeUsed } from "@/lib/access/markAccessCodeUsed";
import {
  isSpecialistScreeningTestKind,
  TEST_KIND_SPECIALIST_SCREENING,
} from "@/lib/access/testKinds";
import { computeSpecialistScreeningScores } from "@/lib/specialistScreening/computeSpecialistScreeningScores";
import { buildSpecialistScreeningInterpretation } from "@/lib/specialistScreening/specialistScreeningInterpretation";
import type { SpecialistScreeningReportJson } from "@/lib/specialistScreening/specialistScreeningReportTypes";
import type { SpecialistScreeningAnswers } from "@/lib/specialistScreening/specialistScreeningQuestions";
import { formatMoscowNow } from "@/lib/datetime/moscowTime";
import { sendSpecialistScreeningUrgentAlertEmail } from "@/lib/email/sendSpecialistScreeningUrgentAlertEmail";
import { runSpecialistScreeningSubmitAiPipeline } from "@/lib/specialistScreening/runSpecialistScreeningSubmitAiPipeline";
import { smtpErrorLogFields } from "@/lib/email/sendScreeningReportEmail";
import { finalizeProctorSessionIfNeeded } from "@/lib/proctor/buildProctorViolationsReport";
import { screeningServerLog, zodIssuesForLog } from "@/lib/logging/screeningServerLog";
import { shortSessionRef } from "@/lib/logging/screeningSessionRef";
import { prisma } from "@/lib/prisma";
import { generateSessionId } from "@/lib/sessionId";
import { specialistScreeningSubmitBodySchema } from "@/lib/validation/specialistScreeningSubmitSchema";

export const dynamic = "force-dynamic";

/**
 * Принимает ответы скрининга PHQ-9/GAD-7/ASRS, сохраняет submission и шлёт письма.
 */
export async function POST(
  req: NextRequest
): Promise<NextResponse<{ ok: true } | { error: string }>> {
  const startedAt = Date.now();

  let jsonBody: unknown;
  try {
    jsonBody = await req.json();
  } catch {
    screeningServerLog("specialist_screening_submit", "json_parse_failed", {
      sessionRef: "unknown",
    });
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  const parsed = specialistScreeningSubmitBodySchema.safeParse(jsonBody);
  if (!parsed.success) {
    const sessionHint =
      typeof jsonBody === "object" &&
      jsonBody !== null &&
      "sessionId" in jsonBody &&
      typeof (jsonBody as { sessionId?: unknown }).sessionId === "string"
        ? shortSessionRef((jsonBody as { sessionId: string }).sessionId)
        : "unknown";
    screeningServerLog("specialist_screening_submit", "validation_failed", {
      sessionRef: sessionHint,
      issues: JSON.stringify(zodIssuesForLog(parsed.error)),
    });
    return NextResponse.json({ error: "Некорректные данные" }, { status: 400 });
  }

  const payload = parsed.data;
  const accessInviteCode = normalizeAccessCode(payload.accessCode);
  let sessionId = payload.sessionId;
  let sessionRef = shortSessionRef(sessionId);

  const assessee = buildAuditAssesseeKey({
    firstName: payload.firstName,
    lastName: payload.lastName,
  });
  if (assessee === null) {
    screeningServerLog("specialist_screening_submit", "name_empty_after_normalize", {
      sessionRef,
    });
    return NextResponse.json({ error: "Некорректные данные" }, { status: 400 });
  }

  const invite = await checkAccessInviteForStartedAudit(payload.accessCode);
  if (invite.status !== "ok" && invite.status !== "used") {
    screeningServerLog("specialist_screening_submit", "invalid_access_code", {
      sessionRef,
      inviteStatus: invite.status,
    });
    return NextResponse.json({ error: "Недействительный код доступа" }, { status: 403 });
  }
  if (invite.status === "ok" && !isSpecialistScreeningTestKind(invite.testKind)) {
    screeningServerLog("specialist_screening_submit", "wrong_test_kind", { sessionRef });
    return NextResponse.json({ error: "Недействительный код доступа" }, { status: 403 });
  }

  const inviteMeta = await prisma.accessInvite.findFirst({
    where: { code: accessInviteCode },
    select: { candidateFolderKey: true },
  });
  const candidateFolderKey = inviteMeta?.candidateFolderKey ?? null;

  const existing = await prisma.specialistScreeningSubmission.findUnique({
    where: { sessionId: payload.sessionId },
    select: {
      answers: true,
      accessInviteCode: true,
      specialistScreeningReport: true,
    },
  });
  if (existing?.specialistScreeningReport != null) {
    if (
      existing.accessInviteCode === accessInviteCode &&
      _answersJsonEqual(existing.answers, payload.answers)
    ) {
      screeningServerLog("specialist_screening_submit", "idempotent_skip", { sessionRef });
      return NextResponse.json({ ok: true }, { status: 200 });
    }
    // Готовый отчёт не затираем: recovery/повтор — отдельная запись.
    sessionId = generateSessionId();
    sessionRef = shortSessionRef(sessionId);
    screeningServerLog("specialist_screening_submit", "forked_new_session", {
      fromSessionRef: shortSessionRef(payload.sessionId),
      sessionRef,
    });
  }

  const answers = payload.answers as SpecialistScreeningAnswers;
  const scores = computeSpecialistScreeningScores(answers);
  const interpretation = buildSpecialistScreeningInterpretation(scores);
  const specialistScreeningReport: SpecialistScreeningReportJson = {
    scores,
    interpretation,
    computedAt: formatMoscowNow(),
    conclusionText: null,
    managerActions: null,
    conclusionGeneratedAt: null,
  };

  const consentAt = new Date(payload.consentRecordedAt);
  const dbStarted = Date.now();
  try {
    await prisma.specialistScreeningSubmission.upsert({
      where: { sessionId },
      create: {
        sessionId,
        assesseeKey: assessee.key,
        assesseeKeyVer: assessee.version,
        firstName: assessee.firstNameDisplay,
        lastName: assessee.lastNameDisplay,
        personalDataConsent: payload.personalDataConsent,
        consentRecordedAt: consentAt,
        answers: payload.answers as Prisma.InputJsonValue,
        specialistScreeningReport:
          specialistScreeningReport as unknown as Prisma.InputJsonValue,
        accessInviteCode,
        candidateFolderKey,
      },
      update: {
        assesseeKey: assessee.key,
        assesseeKeyVer: assessee.version,
        firstName: assessee.firstNameDisplay,
        lastName: assessee.lastNameDisplay,
        personalDataConsent: payload.personalDataConsent,
        consentRecordedAt: consentAt,
        answers: payload.answers as Prisma.InputJsonValue,
        specialistScreeningReport:
          specialistScreeningReport as unknown as Prisma.InputJsonValue,
        accessInviteCode,
        candidateFolderKey,
      },
    });
    screeningServerLog("specialist_screening_submit", "db_upsert_ok", {
      sessionRef,
      durationMs: Date.now() - dbStarted,
    });
  } catch (err) {
    screeningServerLog("specialist_screening_submit", "db_upsert_failed", {
      sessionRef,
      durationMs: Date.now() - dbStarted,
      errorName: err instanceof Error ? err.name : "unknown",
    });
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }

  if (invite.status === "ok") {
    try {
      const marked = await markAccessCodeUsed(
        payload.accessCode,
        TEST_KIND_SPECIALIST_SCREENING
      );
      screeningServerLog("specialist_screening_submit", "access_code_marked_used", {
        sessionRef,
        marked,
      });
    } catch (err) {
      screeningServerLog("specialist_screening_submit", "access_code_mark_used_failed", {
        sessionRef,
        errorName: err instanceof Error ? err.name : "unknown",
      });
    }
  }

  const fullName = `${assessee.lastNameDisplay} ${assessee.firstNameDisplay}`.trim();

  if (scores.phq9Item9Positive) {
    try {
      const urgentSent = await sendSpecialistScreeningUrgentAlertEmail({
        sessionId,
        sessionRef,
        fullName,
        phq9Item9Score: scores.phq9Item9Score,
      });
      screeningServerLog("specialist_screening_submit", "urgent_email_finished", {
        sessionRef,
        sent: urgentSent,
      });
    } catch (err) {
      const smtpFields = smtpErrorLogFields(err);
      screeningServerLog("specialist_screening_submit", "urgent_email_exception", {
        sessionRef,
        errorName: smtpFields.errorName,
        errorMessage: smtpFields.errorMessage,
      });
    }
  }

  try {
    await finalizeProctorSessionIfNeeded(sessionId, TEST_KIND_SPECIALIST_SCREENING);
  } catch (err) {
    screeningServerLog("specialist_screening_submit", "proctor_finalize_failed", {
      sessionRef,
      errorName: err instanceof Error ? err.name : "unknown",
    });
  }

  if (interpretation !== null) {
    void runSpecialistScreeningSubmitAiPipeline({
      sessionId,
      sessionRef,
      fullName,
      interpretation,
      pipelineStartedAt: startedAt,
    });
  } else {
    screeningServerLog("specialist_screening_submit", "pipeline_skipped_no_interpretation", {
      sessionRef,
    });
  }

  screeningServerLog("specialist_screening_submit", "success", {
    sessionRef,
    totalDurationMs: Date.now() - startedAt,
  });

  return NextResponse.json({ ok: true }, { status: 200 });
}

/**
 * Сравнивает JSON ответов без учёта порядка ключей.
 */
function _answersJsonEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(_sortJson(left)) === JSON.stringify(_sortJson(right));
}

function _sortJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(_sortJson);
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b)
    );
    const out: Record<string, unknown> = {};
    for (const [key, nested] of entries) {
      out[key] = _sortJson(nested);
    }
    return out;
  }
  return value;
}

export function GET(): NextResponse<{ error: string }> {
  return NextResponse.json({ error: "Method Not Allowed" }, { status: 405 });
}
