import type { AxisId } from "@/lib/employeeAssessmentReport/types/aiReportTypes";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";
import { scaleToFavorability } from "@/lib/employeeAssessmentReport/constructs/scoreFavorability";

export type AxisTrafficLight = "green" | "yellow" | "red" | "gray";

export type AxisTrafficLightRow = {
  axis: AxisId;
  color: AxisTrafficLight;
  label: string;
};

const AXIS_EVIDENCE: Record<AxisId, readonly string[]> = {
  intellect: [],
  motivation: ["rukavishnikov.pm", "maslach.pa"],
  communication: ["kos.communication"],
  leadership: ["kos.organization"],
  resilience: ["rukavishnikov.pi", "maslach.ee", "stress.sum"],
  responsibility: ["rotter.locus"],
};

const AXIS_LABELS: Record<AxisId, string> = {
  intellect: "Интеллект и обучаемость",
  motivation: "Мотивация и надёжность",
  communication: "Коммуникация и командность",
  leadership: "Управленческий потенциал",
  resilience: "Устойчивость и состояние",
  responsibility: "Ответственность",
};

/**
 * Светофор по 6 осям — считает код, не ИИ (ТЗ §6).
 */
export function computeSummaryAxisTrafficLights(
  scorecards: ReadonlyArray<ScoreCard>
): ReadonlyArray<AxisTrafficLightRow> {
  const favByEvidence = new Map<string, number>();
  for (const card of scorecards) {
    for (const scale of card.scales) {
      const fav = scaleToFavorability(scale);
      if (fav !== null) {
        favByEvidence.set(scale.evidence_id, fav);
      }
    }
  }

  const rows: AxisTrafficLightRow[] = [];
  for (const axis of Object.keys(AXIS_EVIDENCE) as AxisId[]) {
    const evidences = AXIS_EVIDENCE[axis];
    const vals = evidences
      .map((id) => favByEvidence.get(id))
      .filter((v): v is number => v !== undefined);
    let color: AxisTrafficLight = "gray";
    if (vals.length > 0) {
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      if (avg >= 1) {
        color = "green";
      } else if (avg <= -1) {
        color = "red";
      } else {
        color = "yellow";
      }
    }
    rows.push({ axis, color, label: AXIS_LABELS[axis] });
  }
  return rows;
}

export function trafficLightLabelRu(color: AxisTrafficLight): string {
  if (color === "green") {
    return "благоприятно";
  }
  if (color === "red") {
    return "напряжение";
  }
  if (color === "yellow") {
    return "смешанно";
  }
  return "мало данных";
}