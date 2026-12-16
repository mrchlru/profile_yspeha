/**
 * Качества без evidence_id (ТЗ «Словарь качеств»): для требований и рекомендаций.
 */
export type UnmeasuredQuality = {
  id: string;
  report_label: string;
  recommendation: string;
};

export const UNMEASURED_QUALITIES: ReadonlyArray<UnmeasuredQuality> = [
  {
    id: "integrity",
    report_label: "Надёжность и честность",
    recommendation: "Оценка надёжности и лояльности + проверка рекомендаций",
  },
  {
    id: "numeric_finance",
    report_label: "Числовое и финансовое мышление",
    recommendation: "Кейс на расчёт экономики и работу с цифрами",
  },
  {
    id: "attention_to_detail",
    report_label: "Внимательность к деталям",
    recommendation: "Задание на проверку документов / контроль качества",
  },
  {
    id: "leadership_style",
    report_label: "Стиль руководства",
    recommendation: "Интервью по управленческим ситуациям + обратная связь команды",
  },
  {
    id: "professional_standards",
    report_label: "Знание профессиональных стандартов",
    recommendation: "Проверка знаний отраслевых стандартов и регламентов",
  },
];

const BY_ID = new Map(UNMEASURED_QUALITIES.map((row) => [row.id, row]));

export function unmeasuredQualityById(id: string): UnmeasuredQuality | undefined {
  return BY_ID.get(id);
}

export function isUnmeasuredQualityId(id: string): boolean {
  return BY_ID.has(id);
}
