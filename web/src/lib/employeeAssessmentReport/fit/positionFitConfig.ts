/** Пороги вердикта fit (ТЗ §9); калибровка — этап 8. */
export const POSITION_FIT_VERDICT_THRESHOLDS = {
  fitsMinPercent: 75,
  conditionalMinPercent: 55,
  unknownWeightMaxShare: 0.3,
  version: 1 as const,
};