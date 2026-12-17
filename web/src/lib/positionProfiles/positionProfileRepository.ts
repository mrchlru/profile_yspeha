import { Prisma } from "@/generated/prisma/client";

import type {
  PositionProfileV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { createEmptyPositionProfileV2 } from "@/lib/positionProfiles/positionProfileDefaults";
import { buildPositionProfileSlug } from "@/lib/positionProfiles/positionProfileSlug";
import { validatePositionProfileForPublish } from "@/lib/positionProfiles/validatePositionProfileV2";
import type { PositionFitLlmCallMeta } from "@/lib/llm/positionFitLlmTypes";
import { prisma } from "@/lib/prisma";

export type PositionProfileListItem = {
  id: string;
  slug: string;
  title: string;
  archived: boolean;
  currentVersion: number | null;
  currentStatus: "draft" | "published" | null;
  publishedAt: string | null;
  inviteLinksCount: number;
  updatedAt: string;
};

export type PositionProfileDetail = {
  profile: PositionProfileListItem;
  versionId: string;
  sourceText: string;
  sourceFileName: string | null;
  profileJson: PositionProfileV2;
  llmMeta: PositionFitLlmCallMeta | null;
};

/**
 * Список должностей для админки.
 */
export async function listPositionProfiles(): Promise<PositionProfileListItem[]> {
  const [rows, inviteCounts] = await Promise.all([
    prisma.positionProfile.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        currentVersion: {
          select: { version: true, status: true, publishedAt: true },
        },
      },
    }),
    prisma.accessInvite.groupBy({
      by: ["positionProfileId"],
      where: { positionProfileId: { not: null } },
      _count: { _all: true },
    }),
  ]);
  const countByProfileId = new Map(
    inviteCounts
      .filter((row) => row.positionProfileId)
      .map((row) => [row.positionProfileId as string, row._count._all])
  );
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    archived: row.archivedAt !== null,
    currentVersion: row.currentVersion?.version ?? null,
    currentStatus:
      row.currentVersion?.status === "published" || row.currentVersion?.status === "draft"
        ? row.currentVersion.status
        : null,
    publishedAt: row.currentVersion?.publishedAt?.toISOString() ?? null,
    inviteLinksCount: countByProfileId.get(row.id) ?? 0,
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export type PublishedPositionProfileOption = {
  id: string;
  title: string;
  version: number;
  versionId: string;
};

/**
 * Опубликованные должности для выпадающего списка при создании теста.
 */
export async function listPublishedPositionProfileOptions(): Promise<
  ReadonlyArray<PublishedPositionProfileOption>
> {
  const rows = await prisma.positionProfile.findMany({
    where: { archivedAt: null, currentVersion: { status: "published" } },
    include: { currentVersion: { select: { id: true, version: true } } },
    orderBy: { title: "asc" },
  });
  return rows
    .filter((row) => row.currentVersion)
    .map((row) => ({
      id: row.id,
      title: row.title,
      version: row.currentVersion!.version,
      versionId: row.currentVersion!.id,
    }));
}

/**
 * Фиксирует опубликованную версию для нового приглашения.
 */
export async function getPositionProfileVersionRecord(
  versionId: string
): Promise<{ id: string; version: number; profileJson: PositionProfileV2; title: string } | null> {
  const row = await prisma.positionProfileVersion.findUnique({
    where: { id: versionId },
    include: { profile: { select: { title: true, slug: true } } },
  });
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    version: row.version,
    profileJson: row.profileJson as unknown as PositionProfileV2,
    title: row.profile.title,
  };
}

export async function resolvePositionProfileForInvite(
  positionProfileId: string
): Promise<{ positionProfileId: string; positionProfileVersionId: string } | null> {
  const row = await prisma.positionProfile.findFirst({
    where: {
      id: positionProfileId,
      archivedAt: null,
      currentVersion: { status: "published" },
    },
    include: { currentVersion: { select: { id: true } } },
  });
  if (!row?.currentVersion) {
    return null;
  }
  return {
    positionProfileId: row.id,
    positionProfileVersionId: row.currentVersion.id,
  };
}

/**
 * Создаёт должность и черновик версии 1.
 */
export async function createPositionProfileWithSource(input: {
  title: string;
  sourceText: string;
  sourceFileName?: string | null;
  sourceFileMime?: string | null;
  sourceFileData?: Buffer | null;
  profileJson?: PositionProfileV2;
}): Promise<PositionProfileDetail> {
  const title = input.title.trim();
  const activeConflict = await prisma.positionProfile.findFirst({
    where: { title, archivedAt: null },
    select: { id: true },
  });
  if (activeConflict) {
    throw new Error("Должность с таким названием уже есть");
  }

  let slug = buildPositionProfileSlug(title);
  let suffix = 1;
  while (await prisma.positionProfile.findUnique({ where: { slug } })) {
    slug = `${buildPositionProfileSlug(title)}_${String(suffix)}`;
    suffix += 1;
  }

  const profileJson =
    input.profileJson ??
    createEmptyPositionProfileV2({ id: slug, title, version: 1 });

  const created = await prisma.$transaction(async (tx) => {
    const profile = await tx.positionProfile.create({
      data: { slug, title },
    });
    const version = await tx.positionProfileVersion.create({
      data: {
        profileId: profile.id,
        version: 1,
        status: "draft",
        sourceText: input.sourceText,
        sourceFileName: input.sourceFileName ?? null,
        sourceFileMime: input.sourceFileMime ?? null,
        sourceFileData: input.sourceFileData
          ? new Uint8Array(input.sourceFileData)
          : undefined,
        profileJson: profileJson as unknown as Prisma.InputJsonValue,
      },
    });
    await tx.positionProfile.update({
      where: { id: profile.id },
      data: { currentVersionId: version.id },
    });
    return { profile, version };
  });

  return _toDetail(created.profile, created.version);
}

export async function getPositionProfileDetail(
  profileId: string
): Promise<PositionProfileDetail | null> {
  const profile = await prisma.positionProfile.findUnique({
    where: { id: profileId },
    include: { currentVersion: true },
  });
  if (!profile?.currentVersion) {
    return null;
  }
  return _toDetail(profile, profile.currentVersion);
}

export async function updatePositionProfileDraft(input: {
  profileId: string;
  profileJson: PositionProfileV2;
}): Promise<PositionProfileDetail | null> {
  const profile = await prisma.positionProfile.findUnique({
    where: { id: input.profileId },
    include: { currentVersion: true },
  });
  if (!profile?.currentVersion || profile.currentVersion.status !== "draft") {
    return null;
  }
  const version = await prisma.positionProfileVersion.update({
    where: { id: profile.currentVersion.id },
    data: {
      profileJson: input.profileJson as unknown as Prisma.InputJsonValue,
    },
  });
  await prisma.positionProfile.update({
    where: { id: profile.id },
    data: { updatedAt: new Date() },
  });
  return _toDetail(profile, version);
}

/** Исходный файл черновика — чтобы перечитать бланк без повторной загрузки. */
export async function getPositionProfileDraftSourceFile(profileId: string): Promise<{
  title: string;
  fileName: string;
  data: Buffer;
  profileJson: PositionProfileV2;
} | null> {
  const profile = await prisma.positionProfile.findUnique({
    where: { id: profileId },
    include: { currentVersion: true },
  });
  const version = profile?.currentVersion;
  if (!profile || !version || version.status !== "draft") {
    return null;
  }
  if (!version.sourceFileName || !version.sourceFileData) {
    return null;
  }
  return {
    title: profile.title,
    fileName: version.sourceFileName,
    data: Buffer.from(version.sourceFileData),
    profileJson: version.profileJson as unknown as PositionProfileV2,
  };
}

export async function replacePositionProfileDraftFromBlank(input: {
  profileId: string;
  sourceText: string;
  profileJson: PositionProfileV2;
}): Promise<PositionProfileDetail | null> {
  const profile = await prisma.positionProfile.findUnique({
    where: { id: input.profileId },
    include: { currentVersion: true },
  });
  if (!profile?.currentVersion || profile.currentVersion.status !== "draft") {
    return null;
  }
  const version = await prisma.positionProfileVersion.update({
    where: { id: profile.currentVersion.id },
    data: {
      sourceText: input.sourceText,
      profileJson: input.profileJson as unknown as Prisma.InputJsonValue,
    },
  });
  return _toDetail(profile, version);
}

export async function savePositionProfileDraftLlmResult(input: {
  profileId: string;
  profileJson: PositionProfileV2;
  llmMeta: PositionFitLlmCallMeta;
}): Promise<PositionProfileDetail | null> {
  const profile = await prisma.positionProfile.findUnique({
    where: { id: input.profileId },
    include: { currentVersion: true },
  });
  if (!profile?.currentVersion || profile.currentVersion.status !== "draft") {
    return null;
  }
  const version = await prisma.positionProfileVersion.update({
    where: { id: profile.currentVersion.id },
    data: {
      profileJson: input.profileJson as unknown as Prisma.InputJsonValue,
      llmMeta: input.llmMeta as unknown as Prisma.InputJsonValue,
    },
  });
  return _toDetail(profile, version);
}

export async function publishPositionProfile(
  profileId: string
): Promise<{ ok: true; detail: PositionProfileDetail } | { ok: false; issues: string[] }> {
  const profile = await prisma.positionProfile.findUnique({
    where: { id: profileId },
    include: { currentVersion: true },
  });
  if (!profile?.currentVersion) {
    return { ok: false, issues: ["Профиль не найден"] };
  }
  if (profile.currentVersion.status !== "draft") {
    return { ok: false, issues: ["Опубликовать можно только черновик"] };
  }
  const json = profile.currentVersion.profileJson as unknown as PositionProfileV2;
  const issues = validatePositionProfileForPublish(json);
  if (issues.length > 0) {
    return { ok: false, issues: issues.map((i) => `${i.path}: ${i.message}`) };
  }

  const version = await prisma.positionProfileVersion.update({
    where: { id: profile.currentVersion.id },
    data: {
      status: "published",
      publishedAt: new Date(),
    },
  });
  return { ok: true, detail: _toDetail(profile, version) };
}

export async function findPublishedPositionProfile(
  profileKey: string
): Promise<PositionProfileV2 | null> {
  const row = await prisma.positionProfile.findFirst({
    where: {
      archivedAt: null,
      currentVersion: { status: "published" },
      OR: [{ slug: profileKey }, { id: profileKey }],
    },
    include: { currentVersion: true },
  });
  if (row?.currentVersion) {
    return row.currentVersion.profileJson as unknown as PositionProfileV2;
  }
  const published = await loadPublishedPositionProfilesForCatalog();
  return published.find((p) => p.id === profileKey) ?? null;
}

export async function loadPublishedPositionProfilesForCatalog(): Promise<
  ReadonlyArray<PositionProfileV2>
> {
  const rows = await prisma.positionProfile.findMany({
    where: { archivedAt: null, currentVersion: { status: "published" } },
    include: { currentVersion: true },
    orderBy: { title: "asc" },
  });
  return rows
    .filter((r) => r.currentVersion)
    .map((r) => r.currentVersion!.profileJson as unknown as PositionProfileV2);
}

function _toDetail(
  profile: {
    id: string;
    slug: string;
    title: string;
    archivedAt: Date | null;
    updatedAt: Date;
  },
  version: {
    id: string;
    sourceText: string;
    sourceFileName: string | null;
    profileJson: unknown;
    llmMeta: unknown;
    version: number;
    status: string;
    publishedAt: Date | null;
  }
): PositionProfileDetail {
  return {
    profile: {
      id: profile.id,
      slug: profile.slug,
      title: profile.title,
      archived: profile.archivedAt !== null,
      currentVersion: version.version,
      currentStatus: version.status === "published" ? "published" : "draft",
      publishedAt: version.publishedAt?.toISOString() ?? null,
      inviteLinksCount: 0,
      updatedAt: profile.updatedAt.toISOString(),
    },
    versionId: version.id,
    sourceText: version.sourceText,
    sourceFileName: version.sourceFileName,
    profileJson: version.profileJson as unknown as PositionProfileV2,
    llmMeta: (version.llmMeta as PositionFitLlmCallMeta | null) ?? null,
  };
}