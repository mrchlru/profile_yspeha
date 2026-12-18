import type { AuditAnswersMap } from "@/lib/audit/auditAnswers";
import { getAuditStepByIndex } from "@/lib/audit/auditSteps";
import {
  computeGerchikovProfile,
  computeGoalPursuitScores,
  computeKeirseyScores,
  computeKosScores,
  computeRotterScores,
  computeRoweStyleScores,
  computeSchubertScores,
  computeStrelyauScores,
  computeThomasKilmannScores,
  computeTypeAScores,
  gerchikovDominantTypes,
} from "@/lib/audit/report/computeAuditMethodologyScores";
import { computeCfitTotals } from "@/lib/audit/report/computeCfitTotals";
import { computeSectarianismEvaluation } from "@/lib/audit/report/computeSectarianismScores";
import {
  cfitIqToAuditedLevel,
  responsibilityLevelFromRotterInternal,
  riskPropensityFromSchubert,
  roweStyleCountToAuditedLevel,
  stressResilienceFromTypeASum,
  strelyauToAuditedLevel,
} from "@/lib/audit/report/auditScoreCardNorms";
import {
  CFIT_ITEM_COUNT_TOTAL,
  ROWE_STYLE_LABELS,
  type RoweStyleId,
} from "@/lib/audit/report/keys/auditScoringKeys";
import { SECTARIANISM_DETECTION_THRESHOLD_PERCENT } from "@/lib/audit/report/keys/sectarianismScoringKey";
import { burnoutBand, burnoutBandLabel, computeBurnoutScores } from "@/lib/audit/report/computeMbiStep19";
import type { RukavishnikovScaleId } from "@/lib/audit/report/keys/auditScoringKeys";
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
  buildStandardQualityFlags,
  detectItemsNotShown,
  detectSameAnswerPattern,
} from "@/lib/employeeAssessmentReport/scorecard/scoreCardQualityFlags";
import {
  formatNormBand,
  rukavishnikovBandNormRow,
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

  const rowe = _buildRoweCard(input);
  if (rowe) {
    cards.push(rowe);
  }
  const goal = _buildGoalPursuitCard(input);
  if (goal) {
    cards.push(goal);
  }
  const cfit = _buildCfitCard(input);
  if (cfit) {
    cards.push(cfit);
  }
  const strelyau = _buildStrelyauCard(input);
  if (strelyau) {
    cards.push(strelyau);
  }
  const sect = _buildSectarianismCard(input);
  if (sect) {
    cards.push(sect);
  }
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
  const keirsey = _buildKeirseyCard(input);
  if (keirsey) {
    cards.push(keirsey);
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
    const bandLevel = burnoutBand(row.id, row.raw);
    const label = burnoutBandLabel(row.id, row.raw);
    const bandInfo = rukavishnikovBandNormRow(row.id, bandLevel);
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
  const ordered: Array<"ST" | "IN" | "PR" | "PA" | "HO"> = ["ST", "IN", "PR", "PA", "HO"];
  const ranks = ordered
    .map((type) => profile.ranks[type])
    .filter((rank): rank is number => rank !== undefined);
  const minRank = ranks.length > 0 ? Math.min(...ranks) : null;
  const leading =
    minRank === null ? [] : ordered.filter((type) => profile.ranks[type] === minRank);
  const secondaries =
    minRank === null
      ? []
      : ordered.filter((type) => profile.ranks[type] === minRank + 1);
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
      primary: leading[0] ?? dominant[0] ?? null,
      secondary: secondaries[0] ?? null,
      primaries: leading,
      secondaries,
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
  const stepAnswers = input.auditAnswers[step.stepIndex];
  const complete = scores.answered >= 23;
  const scales: ScoreCardScale[] = [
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
  ];
  if (scores.internal !== null) {
    const responsibility = responsibilityLevelFromRotterInternal(scores.internal);
    scales.push({
      scale_id: "responsibility_level",
      name: "Ответственность",
      raw: scores.internal,
      level: responsibility.level,
      level_label: responsibility.level_label,
      norm_band: "16+ интернальных — высокий",
      direction: "higher_is_better",
      evidence_id: "responsibility.level",
    });
  }

  return {
    method_id: "rotter_locus",
    method_name: "Локус контроля (Роттер)",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: complete ? "ok" : "incomplete",
    answered: scores.answered,
    expected: 23,
    scales,
    category: orientation ? { locus: orientation } : null,
    quality_flags: buildStandardQualityFlags({
      incomplete: !complete,
      sameAnswerPattern: detectSameAnswerPattern(stepAnswers, 6),
    }),
  };
}

function _buildKeirseyCard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  const step = getAuditStepByIndex(18);
  if (!step || !input.auditAnswers) {
    return null;
  }
  const scores = computeKeirseyScores(input.auditAnswers[step.stepIndex]);
  if (scores.pairsAnswered === 0 || !scores.typeCode) {
    return null;
  }
  return {
    method_id: "keirsey_temperament",
    method_name: "Кейрси (психотип)",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: scores.pairsAnswered >= scores.pairsTotal ? "ok" : "incomplete",
    answered: scores.pairsAnswered,
    expected: scores.pairsTotal,
    scales: [],
    category: {
      type: scores.typeCode,
      keirsey_type: scores.typeCode,
      code: scores.typeCode,
    },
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
    name: _thomasStyleReportName(style),
    raw: count,
    level: count >= 8 ? "high" : count >= 5 ? "medium" : "low",
    level_label: _thomasPairsLabel(count),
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
      dominants: scores.dominants,
      secondaries: scores.secondaries,
      counts: scores.counts,
    },
    quality_flags: [],
  };
}

function _thomasStyleReportName(style: string): string {
  const labels: Record<string, string> = {
    competing: "Соперничество",
    collaborating: "Сотрудничество",
    compromising: "Компромисс",
    avoiding: "Избегание",
    accommodating: "Уступчивость",
  };
  return labels[style] ?? style;
}

/** Склонение «N пар(а/ы)» для Томаса (4 → «4 пары», не «4 пар»). */
function _thomasPairsLabel(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return `${String(count)} пара`;
  }
  if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) {
    return `${String(count)} пары`;
  }
  return `${String(count)} пар`;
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
  const complete = scores.answered >= 20;
  const resilience = stressResilienceFromTypeASum(scores.sum);
  const stepAnswers = input.auditAnswers[step.stepIndex];
  return {
    method_id: "jenkins_type_a",
    method_name: "Тип А/Б (Дженкинс)",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: complete ? "ok" : "incomplete",
    answered: scores.answered,
    expected: 20,
    scales: [
      {
        scale_id: "sum",
        name: "Сумма типа А/Б",
        raw: scores.sum,
        level: "medium",
        level_label: scores.bandLabel ?? "—",
        norm_band: "0–40",
        direction: "neutral",
        evidence_id: "stress.sum",
      },
      {
        scale_id: "resilience",
        name: "Стрессоустойчивость",
        raw: scores.sum,
        level: resilience.level,
        level_label: resilience.level_label,
        norm_band: "граница типов — 20",
        direction: "higher_is_better",
        evidence_id: "stress.resilience",
      },
    ],
    category: { profile: scores.profile },
    quality_flags: buildStandardQualityFlags({
      incomplete: !complete,
      sameAnswerPattern: detectSameAnswerPattern(stepAnswers, 6),
    }),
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
  const complete = scores.answered >= 25;
  const riskPropensity = riskPropensityFromSchubert(scores);
  const stepAnswers = input.auditAnswers[step.stepIndex];
  const scales: ScoreCardScale[] = [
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
      norm_band: "−30…+20",
      direction: "neutral",
      evidence_id: "schubert.risk",
    },
  ];
  if (riskPropensity) {
    scales.push({
      scale_id: "risk_propensity",
      name: "Склонность к риску",
      raw: scores.sum,
      level: riskPropensity.level,
      level_label: riskPropensity.level_label,
      norm_band: null,
      direction: "higher_is_worse",
      evidence_id: "risk.propensity",
    });
  }
  return {
    method_id: "schubert_risk",
    method_name: "Шуберт (готовность к риску)",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: complete ? "ok" : "incomplete",
    answered: scores.answered,
    expected: 25,
    scales,
    category: null,
    quality_flags: buildStandardQualityFlags({
      incomplete: !complete,
      sameAnswerPattern: detectSameAnswerPattern(stepAnswers, 6),
    }),
  };
}

const ROWE_EVIDENCE_ID: Readonly<Record<RoweStyleId, string>> = {
  1: "rowe.action",
  2: "rowe.process",
  3: "rowe.people",
  4: "rowe.future",
};

function _buildRoweCard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  const step = getAuditStepByIndex(1);
  if (!step || !input.auditAnswers) {
    return null;
  }
  const stepAnswers = input.auditAnswers[step.stepIndex];
  const scores = computeRoweStyleScores(stepAnswers);
  if (scores.pairsAnswered === 0) {
    return null;
  }
  const complete = scores.pairsAnswered >= scores.pairsTotal;
  const scales: ScoreCardScale[] = (Object.keys(scores.styleCounts) as Array<RoweStyleId>).map(
    (styleId) => {
      const count = scores.styleCounts[styleId];
      const audited = roweStyleCountToAuditedLevel(count);
      return {
        scale_id: String(styleId),
        name: ROWE_STYLE_LABELS[styleId],
        raw: count,
        level: audited.level,
        level_label: audited.level_label,
        norm_band: "0–20",
        direction: "higher_is_better",
        evidence_id: ROWE_EVIDENCE_ID[styleId],
      };
    }
  );
  return {
    method_id: "rowe_decision_styles",
    method_name: "Стили принятия решений (Роу)",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: complete ? "ok" : "incomplete",
    answered: scores.pairsAnswered,
    expected: scores.pairsTotal,
    scales,
    category: {
      dominant: scores.dominantStyle,
      dominantStyles: scores.dominantStyles,
    },
    quality_flags: buildStandardQualityFlags({
      incomplete: !complete,
      sameAnswerPattern: detectSameAnswerPattern(stepAnswers, 6),
    }),
  };
}

function _buildGoalPursuitCard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  const step = getAuditStepByIndex(2);
  if (!step || !input.auditAnswers) {
    return null;
  }
  const stepAnswers = input.auditAnswers[step.stepIndex];
  const scores = computeGoalPursuitScores(stepAnswers);
  if (scores.answered === 0 || scores.sum === null) {
    return null;
  }
  const complete = scores.answered >= 10;
  const levelMap: Record<NonNullable<typeof scores.level>, ScoreLevel> = {
    low: "low",
    mid: "medium",
    high: "high",
  };
  return {
    method_id: "goal_pursuit_short",
    method_name: "Напористость в достижении цели",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: complete ? "ok" : "incomplete",
    answered: scores.answered,
    expected: 10,
    scales: [
      {
        scale_id: "sum",
        name: "Сумма напористости",
        raw: scores.sum,
        level: scores.level ? levelMap[scores.level] : "medium",
        level_label: scores.bandLabel ?? "—",
        norm_band: "10–16 / 17–23 / 24–30",
        direction: "higher_is_better",
        evidence_id: "goal.sum",
      },
    ],
    category: null,
    quality_flags: buildStandardQualityFlags({
      incomplete: !complete,
      sameAnswerPattern: detectSameAnswerPattern(stepAnswers, 6),
    }),
  };
}

const CFIT_SCORECARD_STEPS = [10, 11, 12, 13, 14, 15, 16, 17] as const;

function _buildCfitCard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  if (!input.auditAnswers) {
    return null;
  }
  const totals = computeCfitTotals(input.auditAnswers);
  if (totals.answeredTotal === 0) {
    return null;
  }
  const complete = totals.answeredTotal >= totals.scorableTotal;
  const itemsNotShown = totals.byStep.some((row) =>
    detectItemsNotShown(row.total, row.scorable)
  );
  let scales: ScoreCardScale[] = [];
  if (totals.iq !== null) {
    const iqLevel = cfitIqToAuditedLevel(totals.iq);
    scales = [
      {
        scale_id: "iq",
        name: "IQ (CFIT)",
        raw: totals.iq,
        level: iqLevel.level,
        level_label: iqLevel.level_label,
        norm_band: "85–115 средний",
        direction: "higher_is_better",
        evidence_id: "cfit.iq",
      },
    ];
  }
  const samePattern = CFIT_SCORECARD_STEPS.some((stepIndex) => {
    const stepRow = totals.byStep.find((r) => r.stepIndex === stepIndex);
    if (!stepRow || stepRow.scorable < 6) {
      return false;
    }
    return detectSameAnswerPattern(input.auditAnswers?.[stepIndex], 6);
  });

  return {
    method_id: "cfit_intelligence",
    method_name: "Интеллект (CFIT)",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: complete && scales.length > 0 ? "ok" : "incomplete",
    answered: totals.answeredTotal,
    expected: totals.scorableTotal || CFIT_ITEM_COUNT_TOTAL,
    scales,
    category: {
      correctTotal: totals.correctTotal,
      scorableTotal: totals.scorableTotal,
    },
    quality_flags: buildStandardQualityFlags({
      incomplete: !complete || scales.length === 0,
      itemsNotShown,
      sameAnswerPattern: samePattern,
    }),
  };
}

function _buildStrelyauCard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  const step = getAuditStepByIndex(7);
  if (!step || !input.auditAnswers) {
    return null;
  }
  const stepAnswers = input.auditAnswers[step.stepIndex];
  const scores = computeStrelyauScores(stepAnswers);
  if (scores.answered === 0 || scores.diff === null) {
    return null;
  }
  const audited = strelyauToAuditedLevel(scores);
  if (!audited) {
    return null;
  }
  const complete = scores.answered >= 15;
  return {
    method_id: "strelyau_temperament_short",
    method_name: "Адаптивность (Стреляу)",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: complete ? "ok" : "incomplete",
    answered: scores.answered,
    expected: 15,
    scales: [
      {
        scale_id: "flex",
        name: "Психологическая гибкость",
        raw: scores.diff,
        level: audited.level,
        level_label: audited.level_label,
        norm_band: null,
        direction: "higher_is_better",
        evidence_id: "adapt.flex",
      },
    ],
    category: null,
    quality_flags: buildStandardQualityFlags({
      incomplete: !complete,
      sameAnswerPattern: detectSameAnswerPattern(stepAnswers, 6),
    }),
  };
}

function _buildSectarianismCard(input: BuildMethodScoreCardsInput): ScoreCard | null {
  const step = getAuditStepByIndex(26);
  if (!step || !input.auditAnswers) {
    return null;
  }
  const stepAnswers = input.auditAnswers[step.stepIndex];
  const evaluation = computeSectarianismEvaluation(stepAnswers);
  if (evaluation.answeredCount === 0) {
    return null;
  }
  const maxPercent = Math.max(0, ...evaluation.profileScores.map((p) => p.scorePercent));
  const detected = maxPercent >= SECTARIANISM_DETECTION_THRESHOLD_PERCENT;
  const complete = evaluation.complete;
  return {
    method_id: "sectarianism_screening",
    method_name: "Сектантство (скрининг)",
    session_id: input.sessionId,
    completed_at: input.completedAt,
    status: complete ? "ok" : "incomplete",
    answered: evaluation.answeredCount,
    expected: evaluation.totalCount,
    scales: [
      {
        scale_id: "max_percent",
        name: "Максимальное совпадение с профилем",
        raw: maxPercent,
        level: detected ? "very_high" : "low",
        level_label: detected ? "Выявлено (≥ 70%)" : "Не выявлено",
        norm_band: `порог ${String(SECTARIANISM_DETECTION_THRESHOLD_PERCENT)}%`,
        direction: "higher_is_worse",
        evidence_id: "sect.max",
      },
    ],
    category: { detected, detectedProfiles: evaluation.detectedProfiles.map((p) => p.profileId) },
    quality_flags: buildStandardQualityFlags({
      incomplete: !complete,
      sameAnswerPattern: detectSameAnswerPattern(stepAnswers, 6),
    }),
  };
}