/** Показатели, которые считаются и видны HR, но не входят в fit (ТЗ 0.5.4). */
export const POSITION_FIT_REFERENCE_ONLY_EVIDENCE = new Set<string>(["profsb.environment"]);

export function isPositionFitReferenceOnlyEvidence(evidenceId: string): boolean {
  return POSITION_FIT_REFERENCE_ONLY_EVIDENCE.has(evidenceId);
}