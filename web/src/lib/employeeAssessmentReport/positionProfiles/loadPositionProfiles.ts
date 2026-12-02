import { readFileSync } from "fs";
import path from "path";

import type { PositionProfileV1 } from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";

export const POSITION_PROFILES_CATALOG_VERSION = 0;

/**
 * Каталог профилей должностей. Пока пустой — HR добавит JSON позже (этап 7).
 */
export function loadPositionProfiles(): {
  version: typeof POSITION_PROFILES_CATALOG_VERSION;
  profiles: ReadonlyArray<PositionProfileV1>;
} {
  const filePath = path.join(
    process.cwd(),
    "src/lib/employeeAssessmentReport/positionProfiles/catalog.json"
  );
  try {
    const raw = JSON.parse(readFileSync(filePath, "utf8")) as {
      profiles?: PositionProfileV1[];
    };
    const profiles = Array.isArray(raw.profiles) ? raw.profiles : [];
    return { version: POSITION_PROFILES_CATALOG_VERSION, profiles };
  } catch {
    return { version: POSITION_PROFILES_CATALOG_VERSION, profiles: [] };
  }
}

/**
 * Возвращает профиль по id или null.
 */
export function findPositionProfile(profileId: string): PositionProfileV1 | null {
  const { profiles } = loadPositionProfiles();
  return profiles.find((p) => p.id === profileId) ?? null;
}