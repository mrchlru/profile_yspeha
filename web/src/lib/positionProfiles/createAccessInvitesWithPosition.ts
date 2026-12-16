import { inviteExpiresAtFrom } from "@/lib/access/inviteValidity";
import { generateAccessCode } from "@/lib/access/accessCode";
import type { TestKind } from "@/lib/access/testKinds";
import { getAuditBatteryForTestKind } from "@/lib/audit/auditBatteries";
import { generateRandomBatteryStepSequence } from "@/lib/audit/generateRandomBatteryStepSequence";
import { resolvePositionProfileForInvite } from "@/lib/positionProfiles/positionProfileRepository";
import { testKindSupportsPositionProfile } from "@/lib/positionProfiles/testKindSupportsPositionProfile";
import { prisma } from "@/lib/prisma";

export type BulkInviteCandidate = {
  lastName?: string;
  firstName?: string;
  middleName?: string;
  birthDate?: Date | null;
  positionLevel?: string | null;
  folderKey?: string | null;
};

export type CreateAccessInvitesWithPositionInput = {
  testKind: TestKind;
  positionProfileId?: string | null;
  candidates: ReadonlyArray<BulkInviteCandidate>;
  devMode?: boolean;
  avProctorDisabled?: boolean;
};

export type CreateAccessInvitesWithPositionResult =
  | {
      ok: true;
      invites: ReadonlyArray<{ code: string; expiresAt: Date }>;
      positionProfileVersionId: string | null;
    }
  | { ok: false; error: string };

/**
 * Создаёт одно или несколько приглашений с одной должностью (ТЗ этап 3, массовое создание).
 */
export async function createAccessInvitesWithPosition(
  input: CreateAccessInvitesWithPositionInput
): Promise<CreateAccessInvitesWithPositionResult> {
  if (input.candidates.length === 0) {
    return { ok: false, error: "Нет кандидатов для приглашения" };
  }
  if (input.candidates.length > 50) {
    return { ok: false, error: "Не больше 50 приглашений за раз" };
  }

  let positionProfileId: string | undefined;
  let positionProfileVersionId: string | undefined;
  if (input.positionProfileId) {
    if (!testKindSupportsPositionProfile(input.testKind)) {
      return { ok: false, error: "Для этого типа теста должность не задаётся" };
    }
    const resolved = await resolvePositionProfileForInvite(input.positionProfileId);
    if (!resolved) {
      return { ok: false, error: "Должность не найдена или не опубликована" };
    }
    positionProfileId = resolved.positionProfileId;
    positionProfileVersionId = resolved.positionProfileVersionId;
  }

  const battery = getAuditBatteryForTestKind(input.testKind);
  const invites: Array<{ code: string; expiresAt: Date }> = [];

  for (const candidate of input.candidates) {
    let created: { code: string; expiresAt: Date } | null = null;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = generateAccessCode();
      const createdAt = new Date();
      const expiresAt = inviteExpiresAtFrom(createdAt);
      try {
        const row = await prisma.accessInvite.create({
          data: {
            code,
            testKind: input.testKind,
            expiresAt,
            auditBatteryStepOrder: battery
              ? generateRandomBatteryStepSequence(battery)
              : undefined,
            devMode: input.devMode === true,
            avProctorDisabled: input.avProctorDisabled === true,
            candidateLastName: candidate.lastName,
            candidateFirstName: candidate.firstName,
            candidateMiddleName: candidate.middleName,
            candidateBirthDate: candidate.birthDate ?? undefined,
            candidatePositionLevel: candidate.positionLevel ?? undefined,
            candidateFolderKey: candidate.folderKey ?? undefined,
            positionProfileId,
            positionProfileVersionId,
          },
          select: { code: true, expiresAt: true },
        });
        created = row;
        break;
      } catch {
        /* collision on code — retry */
      }
    }
    if (!created) {
      return { ok: false, error: "Не удалось сгенерировать уникальный код" };
    }
    invites.push(created);
  }

  return {
    ok: true,
    invites,
    positionProfileVersionId: positionProfileVersionId ?? null,
  };
}
