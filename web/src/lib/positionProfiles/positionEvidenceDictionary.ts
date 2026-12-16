import type { ScoreLevel } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

export type PositionEvidenceDictionaryEntry = {
  evidence_id: string;
  label: string;
  direction: "higher_is_better" | "higher_is_worse" | "neutral" | "category";
  allowed_levels?: ReadonlyArray<ScoreLevel>;
};

/** Закрытый словарь качеств для черновика профиля (ТЗ этап 2.3). */
export const POSITION_EVIDENCE_DICTIONARY: ReadonlyArray<PositionEvidenceDictionaryEntry> = [
  { evidence_id: "cfit.iq", label: "IQ (CFIT)", direction: "higher_is_better" },
  { evidence_id: "kos.communication", label: "КОС: коммуникация", direction: "higher_is_better" },
  { evidence_id: "kos.organization", label: "КОС: организация", direction: "higher_is_better" },
  { evidence_id: "rukavishnikov.PI", label: "ПИ (выгорание)", direction: "higher_is_worse" },
  { evidence_id: "rukavishnikov.LO", label: "ЛО (выгорание)", direction: "higher_is_worse" },
  { evidence_id: "rukavishnikov.PM", label: "ПМ (мотивация)", direction: "higher_is_better" },
  { evidence_id: "rukavishnikov.IZR", label: "ИЗР (рабочая загрузка)", direction: "higher_is_worse" },
  { evidence_id: "gerchikov.primary", label: "Мотивация (Герчиков)", direction: "category" },
  { evidence_id: "thomas.dominant", label: "Стиль конфликта (Томас–Килманн)", direction: "category" },
  { evidence_id: "keirsey.type", label: "Психотип (Кейрси)", direction: "category" },
  { evidence_id: "responsibility.level", label: "Ответственность", direction: "higher_is_better", allowed_levels: ["low", "medium", "high", "very_high"] },
  { evidence_id: "stress.resilience", label: "Стрессоустойчивость", direction: "higher_is_better" },
  { evidence_id: "risk.propensity", label: "Склонность к риску", direction: "higher_is_worse" },
  { evidence_id: "adapt.flex", label: "Адаптивность (Стреляу)", direction: "higher_is_better" },
  { evidence_id: "goal.sum", label: "Напористость в достижении цели", direction: "higher_is_better" },
  { evidence_id: "rowe.action", label: "Стиль Роу: действие", direction: "higher_is_better" },
  { evidence_id: "sect.max", label: "Сектантство (скрининг)", direction: "higher_is_worse" },
  { evidence_id: "profsb.total", label: "Проф СБ: общий", direction: "higher_is_better" },
  { evidence_id: "profsb.total_job", label: "Проф СБ без «Окружения»", direction: "higher_is_better" },
  { evidence_id: "profsb.education", label: "Проф СБ: образование", direction: "higher_is_better" },
  { evidence_id: "profsb.experience", label: "Проф СБ: опыт", direction: "higher_is_better" },
  { evidence_id: "derived.iq_plus_profsb", label: "IQ + Проф СБ", direction: "higher_is_better" },
];

const EVIDENCE_SET = new Set(POSITION_EVIDENCE_DICTIONARY.map((e) => e.evidence_id));

/** Проверяет, что evidence_id из словаря. */
export function isKnownPositionEvidenceId(evidenceId: string): boolean {
  return EVIDENCE_SET.has(evidenceId);
}

/** Текст словаря для промта ИИ. */
export function formatPositionEvidenceDictionaryForPrompt(): string {
  return POSITION_EVIDENCE_DICTIONARY.map(
    (e) =>
      `- ${e.evidence_id}: ${e.label} (${e.direction}${
        e.allowed_levels ? `; уровни: ${e.allowed_levels.join(", ")}` : ""
      })`
  ).join("\n");
}