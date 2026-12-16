import { QUALITY_DICTIONARY } from "@/lib/employeeAssessmentReport/qualityDictionary";

export type QualityStatusKey = "met" | "partial" | "not_met";

export type QualityStatusTemplates = Readonly<Record<QualityStatusKey, string>>;

const BY_LABEL = new Map(
  QUALITY_DICTIONARY.map((row) => [row.report_label.toLowerCase(), row.evidence_id])
);

/**
 * Короткие шаблоны для запасного отчёта без ИИ (ТЗ 5.5).
 */
export function qualityStatusTemplate(
  qualityLabel: string,
  status: QualityStatusKey
): string {
  const evidenceId = BY_LABEL.get(qualityLabel.trim().toLowerCase());
  const custom = evidenceId ? CUSTOM_TEMPLATES[evidenceId] : undefined;
  if (custom) {
    return custom[status];
  }
  return _defaultTemplate(qualityLabel, status);
}

function _defaultTemplate(quality: string, status: QualityStatusKey): string {
  if (status === "met") {
    return `${quality}: требование выполнено.`;
  }
  if (status === "partial") {
    return `${quality}: показатель близок к норме, но ниже требуемого уровня.`;
  }
  return `${quality}: требование не выполнено.`;
}

const CUSTOM_TEMPLATES: Readonly<Record<string, QualityStatusTemplates>> = {
  "cfit.iq": {
    met: "Интеллект соответствует требованиям должности.",
    partial: "Интеллект ниже целевого уровня: сложные задачи потребуют поддержки.",
    not_met: "Интеллект существенно ниже нормы должности.",
  },
  "kos.communication": {
    met: "Коммуникативные способности достаточны для роли.",
    partial: "Коммуникация слабее нормы: риск сбоев в переговорах и обратной связи.",
    not_met: "Коммуникативные способности не дотягивают до требований должности.",
  },
  "kos.organization": {
    met: "Организаторские способности соответствуют роли.",
    partial: "Организация людей и процессов ниже целевого уровня.",
    not_met: "Организаторские способности не соответствуют должности.",
  },
  "responsibility.level": {
    met: "Ответственность на требуемом уровне.",
    partial: "Ответственность ниже нормы: нужен усиленный контроль сроков.",
    not_met: "Ответственность недостаточна для назначения без сопровождения.",
  },
  "stress.resilience": {
    met: "Стрессоустойчивость соответствует нагрузке должности.",
    partial: "Стрессоустойчивость снижена: риск ошибок при пиковых нагрузках.",
    not_met: "Стрессоустойчивость ниже допустимого для должности.",
  },
  "goal.sum": {
    met: "Целеустремлённость соответствует роли.",
    partial: "Целеустремлённость ниже нормы должности.",
    not_met: "Целеустремлённость не дотягивает до требований.",
  },
  "adapt.flex": {
    met: "Гибкость в новых условиях достаточна.",
    partial: "Адаптация к изменениям ниже целевого уровня.",
    not_met: "Гибкость в новых условиях не соответствует должности.",
  },
  "rukavishnikov.PM": {
    met: "Профессиональная мотивация в норме.",
    partial: "Профессиональная мотивация ниже желаемого уровня.",
    not_met: "Профессиональная мотивация недостаточна для роли.",
  },
  "rukavishnikov.PI": {
    met: "Истощение в допустимых пределах.",
    partial: "Истощение выше желаемого порога.",
    not_met: "Истощение выше допустимого для должности.",
  },
  "rukavishnikov.LO": {
    met: "Отдаление от людей в норме.",
    partial: "Отдаление от людей выше желаемого.",
    not_met: "Отдаление от людей выше допустимого.",
  },
  "derived.iq_plus_profsb": {
    met: "Суммарный показатель интеллекта и биографической оценки соответствует норме.",
    partial: "Суммарный показатель ниже целевого уровня.",
    not_met: "Суммарный показатель существенно ниже нормы должности.",
  },
};

/** Статус требования контекста → ключ шаблона. */
export function qualityStatusKeyFromContextStatus(status: string): QualityStatusKey | null {
  if (status === "выполнено" || status === "met") {
    return "met";
  }
  if (status === "частично" || status === "partial") {
    return "partial";
  }
  if (status === "не выполнено" || status === "not_met") {
    return "not_met";
  }
  return null;
}
