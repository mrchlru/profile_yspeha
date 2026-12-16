import type { AuditAnswersMap } from "@/lib/audit/auditAnswers";
import { getAuditStepByIndex } from "@/lib/audit/auditSteps";
import {
  computeGerchikovProfile,
  computeKosScores,
  computeRotterScores,
  computeSchubertScores,
  computeThomasKilmannScores,
  computeTypeAScores,
  gerchikovDominantTypes,
} from "@/lib/audit/report/computeAuditMethodologyScores";
import {
  burnoutBand,
  burnoutBandLabel,
  computeBurnoutScores,
} from "@/lib/audit/report/computeMbiStep19";
import {
  RUKAVISHNIKOV_BANDS,
  type RukavishnikovScaleId,
} from "@/lib/audit/report/keys/auditScoringKeys";
import { computeMaslachMbiFromAuditStep } from "@/lib/audit/report/computeMaslachMbiFromAuditStep";
import {
  classifyMaslachDp,
  classifyMaslachEe,
  classifyMaslachPa,
} from "@/lib/burnout/maslachBurnoutInterpretation";
import { computeMaslachBurnoutScores } from "@/lib/burnout/computeMaslachBurnoutScores";
import type { MaslachBurnoutAnswers } from "@/lib/burnout/maslachBurnoutQuestions";
import type { AssessmentMethodId } from "@/lib/employeeAssessmentReport/scorecard/methodsRegistry";
import {
  formatNormBand,
  rukavishnikovBandToScoreLevel,
  rukavishnikovScaleDirection,
} from "@/lib/employeeAssessmentReport/scorecard/scoreCardLevel";
import { buildProfSbMethodScoreCard } from "@/lib/profSb/buildProfSbMethodScoreCard";
import type { ProfSbScoreSnapshot } from "@/lib/profSb/profSbScoreTypes";
import type { ScoreCard, ScoreCardScale, ScoreLevel } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

export type BuildMethodScoreCardsInput = {
  sessionId: string;
  completedAt: string;
  auditAnswers?: AuditAnswersMap;
  burnoutAnswers?: MaslachBurnoutAnswers;
  profSbScore?: ProfSbScoreSnapshot | null;
};

/**
 * Строит ScoreCard по методикам, для которых в сессии есть ответы.
 */
export function buildMethodScoreCardsForSession(
  input: BuildMethodScoreCardsInput
): ScoreCard[] {
  const cards: ScoreCard[] = [];

  const ruk = _buildRukavishnikovCard(input);
  if (ruk) {
    cards.push(ruk);
  }
  const maslachAudit = _buildMaslachFromAuditCard(input);
  if (maslachAudit) {
    cards.push(maslachAudit);
  }
  const maslachStandalone = _buildMaslachStandaloneCard(input);
  if (maslachStandalone) {
    cards.push(maslachStandalone);
  }
  const kos = _buildKosCard(input);
  if (kos) {
    cards.push(kos);
  }
  const gerchikov = _buildGerchikovCard(input);
  if (gerchikov) {
    cards.push(gerchikov);
  }
  const rotter = _buildRotterCard(input);
  if (rotter) {
    cards.push(rotter);
  }
  const schubert = _buildSchubertCard(input);
  if (schubert) {
    cards.push(schubert);
  }
  const thomas = _buildThomasCard(input);
  if (thomas) {
    cards.push(thomas);
  }
  const typeA = _buildTypeACard(input);
  if (typeA) {
    cards.push(typeA);
  }
  if (input.profSbScore) {
    cards.push(
      buildProfSbMethodScoreCard({
        sessionId: input.sessionId,
        completedAt: input.completedAt,
        snapshot: input.profSbScore,
      })
    );
  }

  return cards;
}

function _buildRukavishnikovCard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  const step = getAuditStepByIndex(19);
  if (!step || !input.auditAnswers) {
    return null;
  }
  const answers = input.auditAnswers[step.stepIndex];
  const scores = computeBurnoutScores(answers);
  if (scores.answeredCount === 0) {
    return null;
  }
  const status =
    scores.answeredCount >= scores.totalItems
      ? "ok"
      : scores.answeredCount >= scores.totalItems * 0.8
        ? "incomplete"
        : "incomplete";

  const scaleIds: ReadonlyArray<{
    id: RukavishnikovScaleId;
    scale_id: string;
    name: string;
    raw: number | null;
    band: ReturnType<typeof burnoutBand> | null;
  }> = [
    { id: "pi", scale_id: "PI", name: "Психоэмоциональное истощение (ПИ)", raw: scores.pi, band: scores.piBand },
    { id: "lo", scale_id: "LO", name: "Личностное отдаление (ЛО)", raw: scores.lo, band: scores.loBand },
    { id: "pm", scale_id: "PM", name: "Профессиональная мотивация (ПМ)", raw: scores.pm, band: scores.pmBand },
    { id: "ipv", scale_id: "IPV", name: "Индекс психического выгорания (ИПВ)", raw: scores.ipv, band: scores.ipvBand },
    {
      id: "worker_load",
      scale_id: "IZR",
      name: "Индекс рабочей загрузки (ИЗР)",
      raw: scores.workerLoad,
      band: scores.workerLoadBand,
    },
  ];

  const scales: ScoreCardScale[] = [];
  for (const row of scaleIds) {
    if (row.raw === null || row.band === null) {
      continue;
    }
    const bands = RUKAVISHNIKOV_BANDS[row.id];
    const label = burnoutBandLabel(row.id, row.raw);
    const bandInfo = bands.find((b) => label.includes(b.label.slice(0, 8))) ?? bands[3];
    scales.push({
      scale_id: row.scale_id,
      name: row.name,
      raw: row.raw,
      level: rukavishnikovBandToScoreLevel(row.band),
      level_label: label,
      norm_band: formatNormBand(bandInfo?.min ?? 0, bandInfo?.max ?? null),
      direction: rukavishnikovScaleDirection(row.id),
      evidence_id: `rukavishnikov.${row.scale_id}`,
    });
  }

  return {
    method_id: "rukavishnikov_burnout",
    method_name: "Психическое выгорание (Рукавишников)",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: scales.length > 0 ? status : "incomplete",
    answered: scores.answeredCount,
    expected: scores.totalItems,
    scales,
    category: null,
    quality_flags: [],
  };
}

function _buildMaslachFromAuditCard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  const step = getAuditStepByIndex(25);
  if (!step || !input.auditAnswers) {
    return null;
  }
  return _buildMaslachCard(
    input.sessionId,
    input.completedAt,
    computeMaslachMbiFromAuditStep(input.auditAnswers[step.stepIndex]).scores,
    "audit_step_25"
  );
}

function _buildMaslachStandaloneCard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  if (!input.burnoutAnswers) {
    return null;
  }
  return _buildMaslachCard(
    input.sessionId,
    input.completedAt,
    computeMaslachBurnoutScores(input.burnoutAnswers),
    "standalone_burnout"
  );
}

function _buildMaslachCard(
  sessionId: string,
  completedAt: string,
  scores: ReturnType<typeof computeMaslachBurnoutScores>,
  sourceTag: string
): ScoreCard | null {
  if (scores.answeredCount === 0) {
    return null;
  }
  const complete = scores.answeredCount >= scores.totalItems;
  if (scores.ee === null || scores.dp === null || scores.pa === null) {
    return {
      method_id: "maslach_mbi",
      method_name: `Маслач MBI (${sourceTag})`,
      session_id: sessionId,
      completed_at: completedAt,
      status: "incomplete",
      answered: scores.answeredCount,
      expected: scores.totalItems,
      scales: [],
      category: null,
      quality_flags: [],
    };
  }

  const eeLevel = classifyMaslachEe(scores.ee);
  const dpLevel = classifyMaslachDp(scores.dp);
  const paLevel = classifyMaslachPa(scores.pa);

  const scales: ScoreCardScale[] = [
    _maslachScale("EE", "Эмоциональное истощение", scores.ee, eeLevel, "higher_is_worse"),
    _maslachScale("DP", "Деперсонализация", scores.dp, dpLevel, "higher_is_worse"),
    _maslachScale("PA", "Профессиональные достижения", scores.pa, paLevel, "higher_is_better"),
  ];

  return {
    method_id: "maslach_mbi",
    method_name: "Маслач MBI (короткая)",
    session_id: sessionId,
    completed_at: completedAt,
    status: complete ? "ok" : "incomplete",
    answered: scores.answeredCount,
    expected: scores.totalItems,
    scales,
    category: { source: sourceTag },
    quality_flags: [],
  };
}

function _maslachScale(
  scaleId: string,
  name: string,
  raw: number,
  level: "low" | "medium" | "high",
  direction: "higher_is_better" | "higher_is_worse"
): ScoreCardScale {
  const levelMap: Record<typeof level, ScoreLevel> = {
    low: "low",
    medium: "medium",
    high: "high",
  };
  const labels: Record<typeof level, string> = {
    low: "Низкий уровень",
    medium: "Средний уровень",
    high: "Высокий уровень",
  };
  return {
    scale_id: scaleId,
    name,
    raw,
    level: levelMap[level],
    level_label: labels[level],
    norm_band: null,
    direction,
    evidence_id: `maslach.${scaleId}`,
  };
}

function _buildKosCard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  const step = getAuditStepByIndex(23);
  if (!step || !input.auditAnswers) {
    return null;
  }
  const scores = computeKosScores(input.auditAnswers[step.stepIndex]);
  if (scores.answered === 0) {
    return null;
  }
  const status = scores.answered >= 40 ? "ok" : "incomplete";
  const scales: ScoreCardScale[] = [];
  if (scores.commK !== null && scores.commLevel !== null) {
    scales.push({
      scale_id: "communication",
      name: "Коммуникативные склонности",
      raw: Math.round(scores.commK * 100) / 100,
      level: _kosGradeToLevel(scores.commLevel),
      level_label: `Оценка ${scores.commLevel}`,
      norm_band: null,
      direction: "higher_is_better",
      evidence_id: "kos.communication",
    });
  }
  if (scores.orgK !== null && scores.orgLevel !== null) {
    scales.push({
      scale_id: "organization",
      name: "Организаторские склонности",
      raw: Math.round(scores.orgK * 100) / 100,
      level: _kosGradeToLevel(scores.orgLevel),
      level_label: `Оценка ${scores.orgLevel}`,
      norm_band: null,
      direction: "higher_is_better",
      evidence_id: "kos.organization",
    });
  }
  return {
    method_id: "kos_communicative_organizational",
    method_name: "КОС-1",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status,
    answered: scores.answered,
    expected: 40,
    scales,
    category: null,
    quality_flags: [],
  };
}

function _kosGradeToLevel(grade: number): ScoreLevel {
  if (grade <= 1) {
    return "very_low";
  }
  if (grade === 2) {
    return "low";
  }
  if (grade === 3) {
    return "medium";
  }
  if (grade === 4) {
    return "high";
  }
  return "very_high";
}

function _buildGerchikovCard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  const step = getAuditStepByIndex(21);
  if (!step || !input.auditAnswers) {
    return null;
  }
  const profile = computeGerchikovProfile(input.auditAnswers[step.stepIndex]);
  if (profile.answerSlots === 0) {
    return null;
  }
  const dominant = gerchikovDominantTypes(profile);
  return {
    method_id: "gerchikov_motivation",
    method_name: "Герчиков (мотивация)",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: profile.answerSlots >= 16 ? "ok" : "incomplete",
    answered: profile.answerSlots,
    expected: 16,
    scales: [],
    category: {
      primary: dominant[0] ?? null,
      secondary: dominant[1] ?? null,
      counts: profile.counts,
    },
    quality_flags: [],
  };
}

function _buildRotterCard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  const step = getAuditStepByIndex(8);
  if (!step || !input.auditAnswers) {
    return null;
  }
  const scores = computeRotterScores(input.auditAnswers[step.stepIndex]);
  if (scores.answered === 0) {
    return null;
  }
  const orientation = scores.orientation;
  const raw =
    scores.internal !== null && scores.external !== null
      ? scores.internal - scores.external
      : scores.internal ?? scores.external ?? 0;

  return {
    method_id: "rotter_locus",
    method_name: "Локус контроля (Роттер)",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: scores.answered >= 29 ? "ok" : "incomplete",
    answered: scores.answered,
    expected: 29,
    scales: [
      {
        scale_id: "locus",
        name: "Локус контроля",
        raw,
        level:
          orientation === "internal"
            ? "high"
            : orientation === "external"
              ? "low"
              : "medium",
        level_label:
          orientation === "internal"
            ? "Внутренний локус"
            : orientation === "external"
              ? "Внешний локус"
              : orientation === "balanced"
                ? "Сбалансированный"
                : "—",
        norm_band: null,
        direction: "neutral",
        evidence_id: "rotter.locus",
      },
    ],
    category: orientation ? { locus: orientation } : null,
    quality_flags: [],
  };
}

function _buildThomasCard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  const step = getAuditStepByIndex(20);
  if (!step || !input.auditAnswers) {
    return null;
  }
  const scores = computeThomasKilmannScores(input.auditAnswers[step.stepIndex]);
  if (scores.answered === 0) {
    return null;
  }
  const scales: ScoreCardScale[] = (
    Object.entries(scores.counts) as Array<[string, number]>
  ).map(([style, count]) => ({
    scale_id: style,
    name: `Томас–Килманн: ${style}`,
    raw: count,
    level: count >= 8 ? "high" : count >= 5 ? "medium" : "low",
    level_label: `${count} пар`,
    norm_band: "5–7 оптимум",
    direction: "neutral",
    evidence_id: `thomas.${style}`,
  }));

  return {
    method_id: "thomas_kilmann",
    method_name: "Томас–Килманн",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: scores.answered >= scores.totalPairs ? "ok" : "incomplete",
    answered: scores.answered,
    expected: scores.totalPairs,
    scales,
    category: {
      dominant: scores.dominant,
      counts: scores.counts,
    },
    quality_flags: [],
  };
}

function _buildTypeACard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  const step = getAuditStepByIndex(6);
  if (!step || !input.auditAnswers) {
    return null;
  }
  const scores = computeTypeAScores(input.auditAnswers[step.stepIndex]);
  if (scores.answered === 0 || scores.sum === null) {
    return null;
  }
  return {
    method_id: "jenkins_type_a",
    method_name: "Тип А/Б (Дженкинс)",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: scores.answered >= 20 ? "ok" : "incomplete",
    answered: scores.answered,
    expected: 20,
    scales: [
      {
        scale_id: "sum",
        name: "Сумма типа А/Б",
        raw: scores.sum,
        level: "medium",
        level_label: scores.bandLabel ?? "—",
        norm_band: null,
        direction: "neutral",
        evidence_id: "stress.sum",
      },
    ],
    category: { profile: scores.profile },
    quality_flags: [],
  };
}

function _buildSchubertCard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  const step = getAuditStepByIndex(5);
  if (!step || !input.auditAnswers) {
    return null;
  }
  const scores = computeSchubertScores(input.auditAnswers[step.stepIndex]);
  if (scores.answered === 0 || scores.sum === null) {
    return null;
  }
  return {
    method_id: "schubert_risk",
    method_name: "Шуберт (готовность к риску)",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: scores.answered >= 25 ? "ok" : "incomplete",
    answered: scores.answered,
    expected: 25,
    scales: [
      {
        scale_id: "risk_sum",
        name: "Сумма готовности к риску",
        raw: scores.sum,
        level:
          scores.level === "low"
            ? "low"
            : scores.level === "high"
              ? "high"
              : scores.level === "mid"
                ? "medium"
                : "medium",
        level_label: scores.bandLabel ?? "—",
        norm_band: null,
        direction: "neutral",
        evidence_id: "schubert.risk",
      },
    ],
    category: null,
    quality_flags: [],
  };
}