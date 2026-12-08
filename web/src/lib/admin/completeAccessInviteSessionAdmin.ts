import { normalizeAccessCode } from "@/lib/access/accessCode";
import { markAccessCodeUsed } from "@/lib/access/markAccessCodeUsed";
import {
  isAttestationTestKind,
  isAuditAccessTestKind,
  isBurnoutTestKind,
  isProfSbEducationTestKind,
  isSpecialistScreeningTestKind,
  isTestKind,
  TEST_KIND_LABELS,
  TEST_KIND_SCREENING,
  type TestKind,
} from "@/lib/access/testKinds";
import {
  finalizeIncompleteAuditSubmission,
  type FinalizeIncompleteAuditResult,
} from "@/lib/admin/finalizeIncompleteAuditSubmission";
import { findAuditSessionIdForAccessInvite } from "@/lib/admin/findAuditSessionIdForAccessInvite";
import { computeInviteStatus, INVITE_STATUS_IN_PROGRESS } from "@/lib/admin/inviteStatus";
import { screeningServerLog } from "@/lib/logging/screeningServerLog";
import { prisma } from "@/lib/prisma";
import {
  runScreeningReportPipelineForStoredInvite,
  type RunScreeningReportPipelineForStoredInviteResult,
} from "@/lib/screening/runScreeningReportPipelineForStoredInvite";

export type CompleteAccessInviteSessionResult = {
  accessCode: string;
  testKind: TestKind;
  inviteMarkedUsed: boolean;
  screening: RunScreeningReportPipelineForStoredInviteResult | null;
  auditFinalize: FinalizeIncompleteAuditResult | null;
  warnings: string[];
};

/**
 * Принудительно завершает прохождение: дособирает отчёты из БД и помечает код «Пройден».
 * Без сохранённых ответов код не помечается «пройден» (кроме явного forceMarkUsed) —
 * иначе в результатах появляется чип теста без отчёта в папке.
 */
export async function completeAccessInviteSessionAdmin(input: {
  inviteId?: string;
  accessCode?: string;
  forceMarkUsed?: boolean;
}): Promise<CompleteAccessInviteSessionResult> {
  const invite = await _loadInvite(input);
  if (invite.revokedAt !== null) {
    throw new Error("Приглашение отозвано — завершение невозможно");
  }
  if (!isTestKind(invite.testKind)) {
    throw new Error("Неизвестный тип теста");
  }
  const testKind = invite.testKind;

  const accessCode = invite.code;
  const warnings: string[] = [];
  let auditFinalize: FinalizeIncompleteAuditResult | null = null;
  let screening: RunScreeningReportPipelineForStoredInviteResult | null = null;
  let hasStoredAnswers = false;

  if (isAuditAccessTestKind(testKind)) {
    const auditSessionId = await findAuditSessionIdForAccessInvite(accessCode);
    if (auditSessionId !== null) {
      hasStoredAnswers = true;
      try {
        auditFinalize = await finalizeIncompleteAuditSubmission({
          sessionId: auditSessionId,
          accessCode,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Не удалось дособрать аудит";
        warnings.push(message);
        screeningServerLog("admin_invite_complete", "audit_finalize_failed", {
          code: accessCode,
          message: message.slice(0, 300),
        });
      }
    } else {
      warnings.push("Сессия аудита с ответами не найдена");
    }
  }

  if (testKind === TEST_KIND_SCREENING) {
    screening = await runScreeningReportPipelineForStoredInvite(accessCode);
    hasStoredAnswers = screening.ok === true;
    if (screening.ok === false) {
      warnings.push(
        screening.reason === "incomplete_steps"
          ? "Анкета скрининга неполная — отчёт КОТ не собран"
          : "Не удалось собрать отчёт КОТ из сохранённых данных"
      );
    }
  }

  if (isSpecialistScreeningTestKind(testKind)) {
    const linked = await _linkStandaloneSubmissionToFolder({
      accessCode,
      candidateFolderKey: invite.candidateFolderKey,
      candidateFirstName: invite.candidateFirstName,
      candidateLastName: invite.candidateLastName,
      kind: "specialist_screening",
    });
    hasStoredAnswers = linked.found;
    if (!linked.found) {
      warnings.push(
        `Нет сохранённых ответов для «${TEST_KIND_LABELS.specialist_screening}» — в папке нечему появиться`
      );
    }
  }

  if (isBurnoutTestKind(testKind)) {
    const linked = await _linkStandaloneSubmissionToFolder({
      accessCode,
      candidateFolderKey: invite.candidateFolderKey,
      candidateFirstName: invite.candidateFirstName,
      candidateLastName: invite.candidateLastName,
      kind: "burnout",
    });
    hasStoredAnswers = linked.found;
    if (!linked.found) {
      warnings.push(
        `Нет сохранённых ответов для «${TEST_KIND_LABELS.burnout}» — в папке нечему появиться`
      );
    }
  }

  if (isAttestationTestKind(testKind)) {
    const linked = await _linkStandaloneSubmissionToFolder({
      accessCode,
      candidateFolderKey: invite.candidateFolderKey,
      candidateFirstName: invite.candidateFirstName,
      candidateLastName: invite.candidateLastName,
      kind: "attestation",
    });
    hasStoredAnswers = linked.found;
    if (!linked.found) {
      warnings.push(
        `Нет сохранённых ответов для «${TEST_KIND_LABELS.attestation}» — в папке нечему появиться`
      );
    }
  }

  if (isProfSbEducationTestKind(testKind)) {
    const linked = await _linkStandaloneSubmissionToFolder({
      accessCode,
      candidateFolderKey: invite.candidateFolderKey,
      candidateFirstName: invite.candidateFirstName,
      candidateLastName: invite.candidateLastName,
      kind: "prof_sb_education",
    });
    hasStoredAnswers = linked.found;
    if (!linked.found) {
      warnings.push(
        `Нет сохранённых ответов для «${TEST_KIND_LABELS.prof_sb_education}» — в папке нечему появиться`
      );
    }
  }

  const refreshed = await prisma.accessInvite.findUnique({
    where: { id: invite.id },
    select: { usedAt: true },
  });

  let inviteMarkedUsed = refreshed?.usedAt !== null && refreshed?.usedAt !== undefined;
  if (!inviteMarkedUsed) {
    const status = computeInviteStatus({
      revokedAt: invite.revokedAt,
      usedAt: invite.usedAt,
      startedAt: invite.startedAt,
      expiresAt: invite.expiresAt,
    });
    const canMarkBecauseData =
      hasStoredAnswers ||
      auditFinalize !== null ||
      (screening !== null && screening.ok === true);
    const canForce =
      input.forceMarkUsed === true ||
      (status === INVITE_STATUS_IN_PROGRESS && canMarkBecauseData);
    if (canForce || canMarkBecauseData) {
      if (!canMarkBecauseData && input.forceMarkUsed !== true) {
        warnings.push("Код не помечен пройденным — нет сохранённых ответов для отчёта");
      } else if (!canMarkBecauseData && input.forceMarkUsed === true) {
        inviteMarkedUsed = await markAccessCodeUsed(accessCode, testKind);
        warnings.push(
          "Код помечен пройденным принудительно без ответов — в папке отчёта не будет"
        );
      } else {
        inviteMarkedUsed = await markAccessCodeUsed(accessCode, testKind);
        if (!inviteMarkedUsed) {
          warnings.push("Код не обновлён (возможно, уже пройден или тип теста не совпадает)");
        }
      }
    } else {
      warnings.push("Код не помечен пройденным — нет сохранённых ответов для отчёта");
    }
  }

  screeningServerLog("admin_invite_complete", "done", {
    code: accessCode,
    marked: inviteMarkedUsed,
    warningCount: warnings.length,
  });

  return {
    accessCode,
    testKind,
    inviteMarkedUsed,
    screening,
    auditFinalize,
    warnings,
  };
}

async function _linkStandaloneSubmissionToFolder(input: {
  accessCode: string;
  candidateFolderKey: string | null;
  candidateFirstName: string | null;
  candidateLastName: string | null;
  kind: "specialist_screening" | "burnout" | "attestation" | "prof_sb_education";
}): Promise<{ found: boolean }> {
  const code = normalizeAccessCode(input.accessCode);
  const bindData = {
    accessInviteCode: code,
    ...(input.candidateFolderKey ? { candidateFolderKey: input.candidateFolderKey } : {}),
  };

  if (input.kind === "specialist_screening") {
    const row =
      (await prisma.specialistScreeningSubmission.findFirst({
        where: { accessInviteCode: code },
        select: { sessionId: true, candidateFolderKey: true, answers: true },
        orderBy: { createdAt: "desc" },
      })) ??
      (await _findOrphanSubmissionByName({
        kind: "specialist_screening",
        firstName: input.candidateFirstName,
        lastName: input.candidateLastName,
      }));
    if (row === null || !_jsonHasKeys(row.answers)) {
      return { found: false };
    }
    await prisma.specialistScreeningSubmission.update({
      where: { sessionId: row.sessionId },
      data: bindData,
    });
    return { found: true };
  }

  if (input.kind === "burnout") {
    const row =
      (await prisma.burnoutSubmission.findFirst({
        where: { accessInviteCode: code },
        select: { sessionId: true, candidateFolderKey: true, answers: true },
        orderBy: { createdAt: "desc" },
      })) ??
      (await _findOrphanSubmissionByName({
        kind: "burnout",
        firstName: input.candidateFirstName,
        lastName: input.candidateLastName,
      }));
    if (row === null || !_jsonHasKeys(row.answers)) {
      return { found: false };
    }
    await prisma.burnoutSubmission.update({
      where: { sessionId: row.sessionId },
      data: bindData,
    });
    return { found: true };
  }

  if (input.kind === "attestation") {
    const row =
      (await prisma.attestationSubmission.findFirst({
        where: { accessInviteCode: code },
        select: { sessionId: true, candidateFolderKey: true, answers: true },
        orderBy: { createdAt: "desc" },
      })) ??
      (await _findOrphanSubmissionByName({
        kind: "attestation",
        firstName: input.candidateFirstName,
        lastName: input.candidateLastName,
      }));
    if (row === null || !_jsonHasKeys(row.answers)) {
      return { found: false };
    }
    await prisma.attestationSubmission.update({
      where: { sessionId: row.sessionId },
      data: bindData,
    });
    return { found: true };
  }

  const row =
    (await prisma.profSbEducationSubmission.findFirst({
      where: { accessInviteCode: code },
      select: { sessionId: true, candidateFolderKey: true, answers: true },
      orderBy: { createdAt: "desc" },
    })) ??
    (await _findOrphanSubmissionByName({
      kind: "prof_sb_education",
      firstName: input.candidateFirstName,
      lastName: input.candidateLastName,
    }));
  if (row === null || !_jsonHasKeys(row.answers)) {
    return { found: false };
  }
  await prisma.profSbEducationSubmission.update({
    where: { sessionId: row.sessionId },
    data: bindData,
  });
  return { found: true };
}

type OrphanSubmissionHit = {
  sessionId: string;
  candidateFolderKey: string | null;
  answers: unknown;
};

/**
 * Ищет ответы без привязки к коду (старый sync не писал accessInviteCode).
 */
async function _findOrphanSubmissionByName(input: {
  kind: "specialist_screening" | "burnout" | "attestation" | "prof_sb_education";
  firstName: string | null;
  lastName: string | null;
}): Promise<OrphanSubmissionHit | null> {
  const firstName = input.firstName?.trim() ?? "";
  const lastName = input.lastName?.trim() ?? "";
  if (firstName.length === 0 || lastName.length === 0) {
    return null;
  }
  const where = {
    accessInviteCode: null,
    firstName: { equals: firstName, mode: "insensitive" as const },
    lastName: { equals: lastName, mode: "insensitive" as const },
  };
  if (input.kind === "specialist_screening") {
    return prisma.specialistScreeningSubmission.findFirst({
      where,
      select: { sessionId: true, candidateFolderKey: true, answers: true },
      orderBy: { createdAt: "desc" },
    });
  }
  if (input.kind === "burnout") {
    return prisma.burnoutSubmission.findFirst({
      where,
      select: { sessionId: true, candidateFolderKey: true, answers: true },
      orderBy: { createdAt: "desc" },
    });
  }
  if (input.kind === "attestation") {
    return prisma.attestationSubmission.findFirst({
      where,
      select: { sessionId: true, candidateFolderKey: true, answers: true },
      orderBy: { createdAt: "desc" },
    });
  }
  return prisma.profSbEducationSubmission.findFirst({
    where,
    select: { sessionId: true, candidateFolderKey: true, answers: true },
    orderBy: { createdAt: "desc" },
  });
}

function _jsonHasKeys(value: unknown): boolean {
  return typeof value === "object" && value !== null && Object.keys(value).length > 0;
}

async function _loadInvite(input: {
  inviteId?: string;
  accessCode?: string;
}): Promise<{
  id: string;
  code: string;
  testKind: string;
  revokedAt: Date | null;
  usedAt: Date | null;
  startedAt: Date | null;
  expiresAt: Date;
  candidateFolderKey: string | null;
  candidateFirstName: string | null;
  candidateLastName: string | null;
}> {
  const inviteId = input.inviteId?.trim() ?? "";
  const accessCodeRaw = input.accessCode?.trim() ?? "";
  const inviteSelect = {
    id: true,
    code: true,
    testKind: true,
    revokedAt: true,
    usedAt: true,
    startedAt: true,
    expiresAt: true,
    candidateFolderKey: true,
    candidateFirstName: true,
    candidateLastName: true,
  } as const;

  if (inviteId.length === 0 && accessCodeRaw.length === 0) {
    throw new Error("Укажите inviteId или accessCode");
  }

  if (inviteId.length > 0) {
    const row = await prisma.accessInvite.findUnique({
      where: { id: inviteId },
      select: inviteSelect,
    });
    if (row === null) {
      throw new Error("Приглашение не найдено");
    }
    if (accessCodeRaw.length > 0 && normalizeAccessCode(accessCodeRaw) !== row.code) {
      throw new Error("Код не совпадает с выбранным приглашением");
    }
    return row;
  }

  const code = normalizeAccessCode(accessCodeRaw);
  const row = await prisma.accessInvite.findFirst({
    where: { code },
    select: inviteSelect,
  });
  if (row === null) {
    throw new Error("Приглашение не найдено");
  }
  return row;
}
