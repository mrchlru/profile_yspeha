import type { ScoreDirection } from "@/lib/employeeAssessmentReport/types/scoreCardTypes";

export type QualityDictionaryEntry = {
  evidence_id: string;
  report_label: string;
  direction: ScoreDirection | "depends_on_role" | "optimum_band" | "category";
};

/** Единый словарь названий для отчёта и ИИ (ТЗ «Словарь качеств»). */
export const QUALITY_DICTIONARY: ReadonlyArray<QualityDictionaryEntry> = [
  { evidence_id: "cfit.iq", report_label: "Интеллект", direction: "higher_is_better" },
  { evidence_id: "kos.communication", report_label: "Коммуникативные способности", direction: "higher_is_better" },
  { evidence_id: "kos.organization", report_label: "Организаторские способности", direction: "higher_is_better" },
  { evidence_id: "responsibility.level", report_label: "Ответственность", direction: "higher_is_better" },
  { evidence_id: "stress.resilience", report_label: "Стрессоустойчивость", direction: "higher_is_better" },
  { evidence_id: "risk.propensity", report_label: "Склонность к риску", direction: "depends_on_role" },
  { evidence_id: "goal.sum", report_label: "Целеустремлённость", direction: "higher_is_better" },
  { evidence_id: "adapt.flex", report_label: "Гибкость в новых условиях", direction: "higher_is_better" },
  { evidence_id: "rowe.action", report_label: "Деловой стиль: ориентация на действие и результат", direction: "depends_on_role" },
  { evidence_id: "rowe.process", report_label: "Следование процессам и регламентам", direction: "depends_on_role" },
  { evidence_id: "rowe.people", report_label: "Деловой стиль: ориентация на людей", direction: "depends_on_role" },
  { evidence_id: "rowe.future", report_label: "Деловой стиль: стратегическое мышление", direction: "depends_on_role" },
  { evidence_id: "thomas.competing", report_label: "Поведение в конфликте: соперничество", direction: "optimum_band" },
  { evidence_id: "thomas.collaborating", report_label: "Поведение в конфликте: сотрудничество", direction: "optimum_band" },
  { evidence_id: "thomas.compromising", report_label: "Поведение в конфликте: компромисс", direction: "optimum_band" },
  { evidence_id: "thomas.avoiding", report_label: "Поведение в конфликте: избегание", direction: "optimum_band" },
  { evidence_id: "thomas.accommodating", report_label: "Поведение в конфликте: уступчивость", direction: "optimum_band" },
  { evidence_id: "gerchikov.PR", report_label: "Трудовая мотивация: профессиональная", direction: "category" },
  { evidence_id: "gerchikov.IN", report_label: "Трудовая мотивация: на заработок", direction: "category" },
  { evidence_id: "gerchikov.PA", report_label: "Трудовая мотивация: на благо компании", direction: "category" },
  { evidence_id: "gerchikov.HO", report_label: "Трудовая мотивация: хозяйская", direction: "category" },
  { evidence_id: "gerchikov.LU", report_label: "Трудовая мотивация: избегающая", direction: "category" },
  { evidence_id: "rukavishnikov.PI", report_label: "Эмоциональное и физическое истощение", direction: "higher_is_worse" },
  { evidence_id: "rukavishnikov.LO", report_label: "Эмоциональное отдаление от людей", direction: "higher_is_worse" },
  { evidence_id: "rukavishnikov.PM", report_label: "Профессиональная мотивация", direction: "higher_is_better" },
  { evidence_id: "rukavishnikov.IPV", report_label: "Общий индекс выгорания", direction: "higher_is_worse" },
  { evidence_id: "rukavishnikov.IZR", report_label: "Рабочая загрузка", direction: "higher_is_worse" },
  { evidence_id: "maslach.EE", report_label: "Усталость от работы", direction: "higher_is_worse" },
  { evidence_id: "maslach.DP", report_label: "Цинизм и отстранённость", direction: "higher_is_worse" },
  { evidence_id: "maslach.PA", report_label: "Ощущение своей компетентности", direction: "higher_is_better" },
  { evidence_id: "sect.max", report_label: "Признаки вовлечённости в деструктивные группы", direction: "higher_is_worse" },
  { evidence_id: "gerchikov.primary", report_label: "Ведущий тип трудовой мотивации", direction: "category" },
  { evidence_id: "thomas.dominant", report_label: "Ведущий способ поведения в конфликте", direction: "category" },
  { evidence_id: "keirsey.type", report_label: "Тип личности", direction: "category" },
  { evidence_id: "profsb.total", report_label: "Биографическая оценка: общая", direction: "higher_is_better" },
  { evidence_id: "profsb.total_job", report_label: "Биографическая оценка без «Окружения»", direction: "higher_is_better" },
  { evidence_id: "profsb.experience", report_label: "Биографическая оценка: опыт", direction: "higher_is_better" },
  { evidence_id: "profsb.environment", report_label: "Биографическая оценка: окружение", direction: "neutral" },
  { evidence_id: "profsb.education", report_label: "Биографическая оценка: образование", direction: "higher_is_better" },
  { evidence_id: "logic.sum", report_label: "Логическое мышление", direction: "higher_is_better" },
  { evidence_id: "derived.iq_plus_profsb", report_label: "Интеллект и биографическая оценка, суммарно", direction: "higher_is_better" },
];

const BY_ID = new Map(QUALITY_DICTIONARY.map((row) => [row.evidence_id, row]));

/** Название показателя в отчёте и текстах ИИ. */
export function qualityReportLabel(evidenceId: string, fallback?: string): string {
  return BY_ID.get(evidenceId)?.report_label ?? fallback ?? evidenceId;
}