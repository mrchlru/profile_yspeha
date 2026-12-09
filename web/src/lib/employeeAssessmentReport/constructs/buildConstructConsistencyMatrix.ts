import {
  CONSTRUCT_TWIN_EVIDENCE_PAIRS,
  resolveConstructForEvidence,
} from "@/lib/employeeAssessmentReport/constructs/constructEvidenceCatalog";
import { scaleToFavorability } from "@/lib/employeeAssessmentReport/constructs/scoreFavorability";
import type { ConstructId } from "@/lib/employeeAssessmentReport/types/aiReportTypes";
import type { ScoreCard } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

export type ConstructMatrixEvidenceRow = {
  evidence_id: string;
  method_id: string;
  session_id: string;
  completed_at: string;
  level: string;
  favorability: number;
};

export type ConstructMatrixRow = {
  construct_id: ConstructId;
  evidences: ConstructMatrixEvidenceRow[];
  spread: number;
  has_divergence: boolean;
  twin_alerts: ReadonlyArray<{ pair: [string, string]; delta: number }>;
};

export type ConstructConsistencyMatrix = {
  version: 1;
  rows: ConstructMatrixRow[];
};

/**
 * Строит матрицу согласованности по текущим и историческим ScoreCard.
 */
export function buildConstructConsistencyMatrix(
  current: ReadonlyArray<ScoreCard>,
  history: ReadonlyArray<ScoreCard>
): ConstructConsistencyMatrix {
  const allCards = [...current, ...history];
  const byConstruct = new Map<ConstructId, ConstructMatrixEvidenceRow[]>();

  for (const card of allCards) {
    for (const scale of card.scales) {
      const construct = resolveConstructForEvidence(scale.evidence_id);
      const fav = scaleToFavorability(scale);
      if (!construct || fav === null) {
        continue;
      }
      const row: ConstructMatrixEvidenceRow = {
        evidence_id: scale.evidence_id,
        method_id: card.method_id,
        session_id: card.session_id,
        completed_at: card.completed_at,
        level: String(scale.level),
        favorability: fav,
      };
      const bucket = byConstruct.get(construct) ?? [];
      bucket.push(row);
      byConstruct.set(construct, bucket);
    }
  }

  const rows: ConstructMatrixRow[] = [];
  for (const [construct_id, evidences] of byConstruct) {
    const favs = evidences.map((e) => e.favorability);
    const spread = favs.length > 0 ? Math.max(...favs) - Math.min(...favs) : 0;
    const twin_alerts = _twinAlerts(evidences);
    const twinDiverged = twin_alerts.some((t) => t.delta > 1);
    const has_divergence = spread >= 2 || twinDiverged;
    rows.push({
      construct_id,
      evidences,
      spread,
      has_divergence,
      twin_alerts,
    });
  }

  rows.sort((a, b) => a.construct_id.localeCompare(b.construct_id));
  return { version: 1, rows };
}

function _twinAlerts(
  evidences: ReadonlyArray<ConstructMatrixEvidenceRow>
): ConstructMatrixRow["twin_alerts"] {
  const byId = new Map(evidences.map((e) => [e.evidence_id, e.favorability]));
  const alerts: { pair: [string, string]; delta: number }[] = [];
  for (const pair of CONSTRUCT_TWIN_EVIDENCE_PAIRS) {
    const a = byId.get(pair[0]);
    const b = byId.get(pair[1]);
    if (a === undefined || b === undefined) {
      continue;
    }
    alerts.push({ pair: [pair[0], pair[1]], delta: Math.abs(a - b) });
  }
  return alerts;
}