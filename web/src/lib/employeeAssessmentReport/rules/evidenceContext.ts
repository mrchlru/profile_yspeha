import type { ScoreCard, ScoreLevel } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

const LEVEL_RANK: Record<string, number> = {
  very_low: 0,
  low: 1,
  medium: 2,
  high: 3,
  very_high: 4,
  category: 2,
};

/**
 * Контекст значений evidence_id для движка правил.
 */
export type EvidenceContext = {
  scales: Map<string, { level: string; raw: number }>;
  categories: Map<string, Record<string, unknown>>;
  quality: Map<string, boolean>;
};

/**
 * Собирает контекст из актуальных ScoreCard и флагов качества.
 */
export function buildEvidenceContext(
  scorecards: ReadonlyArray<ScoreCard>,
  qualityFlags: ReadonlyArray<string>
): EvidenceContext {
  const scales = new Map<string, { level: string; raw: number }>();
  const categories = new Map<string, Record<string, unknown>>();

  for (const card of scorecards) {
    for (const scale of card.scales) {
      scales.set(scale.evidence_id, { level: String(scale.level), raw: scale.raw });
    }
    if (card.category) {
      categories.set(card.method_id, card.category);
    }
    if (card.method_id === "gerchikov_motivation" && card.category) {
      categories.set("gerchikov", card.category);
    }
    if (card.method_id === "rotter_locus" && card.category) {
      categories.set("rotter", card.category);
    }
    if (card.method_id === "thomas_kilmann" && card.category) {
      categories.set("thomas", card.category);
    }
    if (card.method_id === "jenkins_type_a" && card.category) {
      categories.set("stress", card.category);
    }
  }

  const quality = new Map<string, boolean>();
  quality.set("quality.straight_lining", qualityFlags.includes("straight_lining"));
  quality.set("quality.too_fast", qualityFlags.includes("too_fast"));
  quality.set("quality.social_desirability", qualityFlags.includes("social_desirability"));

  return { scales, categories, quality };
}

/**
 * Проверяет один сигнал правила.
 */
export function evaluateRuleSignal(
  ctx: EvidenceContext,
  evidence: string,
  op: string,
  value: string | ReadonlyArray<string> | ScoreLevel
): boolean {
  if (evidence.startsWith("quality.")) {
    const q = ctx.quality.get(evidence) ?? false;
    if (op === "eq" && value === "true") {
      return q;
    }
    return false;
  }

  if (evidence === "gerchikov.category") {
    const cat = ctx.categories.get("gerchikov");
    const types = _gerchikovTypes(cat);
    if (op === "includes_any" && Array.isArray(value)) {
      return value.some((t) => types.includes(t));
    }
    return false;
  }

  if (evidence === "rotter.locus") {
    const cat = ctx.categories.get("rotter");
    const locus = cat && typeof cat.locus === "string" ? cat.locus : null;
    if (op === "eq" && typeof value === "string") {
      if (value === "external") {
        return locus === "external";
      }
      if (value === "internal") {
        return locus === "internal";
      }
    }
    return false;
  }

  if (evidence.startsWith("thomas.")) {
    const cat = ctx.categories.get("thomas");
  const styleKey = evidence.replace("thomas.", "");
    if (op === "dominant_style" && typeof value === "string") {
      return cat?.dominant === value;
    }
    if (op === "style_level_gte") {
      const count = _thomasCount(cat, styleKey);
      return count !== null && count >= 8;
    }
    return false;
  }

  if (evidence === "stress.type") {
    const cat = ctx.categories.get("stress");
    const profile = cat && typeof cat.profile === "string" ? cat.profile : null;
    if (op === "eq" && typeof value === "string") {
      if (value === "type_a") {
        return profile === "type_a" || profile === "type_a_tendency";
      }
      if (value === "type_b") {
        return profile === "type_b" || profile === "type_b_tendency";
      }
    }
    return false;
  }

  const scale = ctx.scales.get(evidence);
  if (!scale) {
    return false;
  }

  if (op === "level_gte" && typeof value === "string") {
    return _levelRank(scale.level) >= _levelRank(value);
  }
  if (op === "level_lte" && typeof value === "string") {
    return _levelRank(scale.level) <= _levelRank(value);
  }
  if (op === "eq" && typeof value === "string") {
    return scale.level === value;
  }

  return false;
}

function _levelRank(level: string): number {
  return LEVEL_RANK[level] ?? 2;
}

function _gerchikovTypes(cat: Record<string, unknown> | undefined): string[] {
  if (!cat) {
    return [];
  }
  const out: string[] = [];
  if (typeof cat.primary === "string") {
    out.push(cat.primary);
  }
  if (typeof cat.secondary === "string") {
    out.push(cat.secondary);
  }
  return out;
}

function _thomasCount(cat: Record<string, unknown> | undefined, style: string): number | null {
  if (!cat?.counts || typeof cat.counts !== "object") {
    return null;
  }
  const counts = cat.counts as Record<string, unknown>;
  const v = counts[style];
  return typeof v === "number" ? v : null;
}