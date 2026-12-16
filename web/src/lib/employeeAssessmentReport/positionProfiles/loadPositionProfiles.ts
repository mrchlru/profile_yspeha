import type { PositionProfileV1 } from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { positionProfileV2ToV1 } from "@/lib/positionProfiles/positionProfileV2ToV1";
import {
  findPublishedPositionProfile,
  loadPublishedPositionProfilesForCatalog,
} from "@/lib/positionProfiles/positionProfileRepository";

export const POSITION_PROFILES_CATALOG_VERSION = 1 as const;

/**
 * Опубликованные профили должностей из БД (ТЗ этап 2).
 */
export async function loadPositionProfiles(): Promise<{
  version: typeof POSITION_PROFILES_CATALOG_VERSION;
  profiles: ReadonlyArray<PositionProfileV1>;
}> {
  const published = await loadPublishedPositionProfilesForCatalog();
  return {
    version: POSITION_PROFILES_CATALOG_VERSION,
    profiles: published.map((p) => positionProfileV2ToV1(p)),
  };
}

/**
 * Возвращает опубликованный профиль по slug (id в JSON профиля).
 */
export async function findPositionProfile(profileId: string): Promise<PositionProfileV1 | null> {
  const profile = await findPublishedPositionProfile(profileId);
  return profile ? positionProfileV2ToV1(profile) : null;
}