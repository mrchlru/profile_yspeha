import type {
  PositionProfileV2,
  PositionStopFactorV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";

/** Так начинается цель, собранная из обязанностей: в самом бланке цели не было. */
export const DERIVED_GOAL_PREFIX = "Основные направления работы:";

/** Базовые стоп-факторы — всегда добавляются кодом (ТЗ 2.3). */
export const BASE_POSITION_STOP_FACTORS: ReadonlyArray<PositionStopFactorV2> = [
  {
    id: "s_sect",
    label: "Вовлечённость в деструктивные группы",
    evidence: "sect.max",
    op: "gte",
    value: 70,
  },
  {
    id: "s_burnout",
    label: "Критическая рабочая загрузка",
    evidence: "rukavishnikov.IZR",
    op: "gte",
    value: 81,
  },
];

/**
 * Пустой черновик профиля до генерации ИИ.
 */
export function createEmptyPositionProfileV2(input: {
  id: string;
  title: string;
  version: number;
}): PositionProfileV2 {
  return {
    id: input.id,
    version: input.version,
    title: input.title,
    goal: "",
    duty_groups: [],
    requirements: [],
    stop_factors: [...BASE_POSITION_STOP_FACTORS],
    motivation_fit: { preferred: [], acceptable: [], undesired: [] },
  };
}

/** Добавляет базовые стоп-факторы, если их нет. */
export function ensureBaseStopFactors(profile: PositionProfileV2): PositionProfileV2 {
  const existing = new Set(profile.stop_factors.map((s) => s.id));
  const merged = [...profile.stop_factors];
  for (const base of BASE_POSITION_STOP_FACTORS) {
    if (!existing.has(base.id)) {
      merged.push(base);
    }
  }
  return { ...profile, stop_factors: merged };
}