import { burnoutBand, burnoutBandLabel } from "@/lib/audit/report/computeMbiStep19";
import type {
  RukavishnikovBandLevel,
  RukavishnikovScaleId,
} from "@/lib/audit/report/keys/auditScoringKeys";

const BAND_NARRATIVE_PHRASE: Readonly<Record<RukavishnikovBandLevel, string>> = {
  extremely_low: "Крайне низкое значение",
  low: "Низкое значение",
  mid: "Среднее значение",
  high: "Высокое значение",
  extremely_high: "Крайне высокое значение",
};

/**
 * Фраза уровня для нарратива отчёта (ПИ / ЛО / ПМ и др.) — по таблице норм, без угадывания по подстроке.
 */
export function rukavishnikovNarrativeResultPhrase(
  scale: RukavishnikovScaleId,
  score: number
): string {
  if (scale === "worker_load") {
    const label = burnoutBandLabel("worker_load", score);
    return label.charAt(0).toUpperCase() + label.slice(1);
  }
  const band = burnoutBand(scale, score);
  return BAND_NARRATIVE_PHRASE[band];
}