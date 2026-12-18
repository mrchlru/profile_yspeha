/**
 * Единые коды категорий: в бланке типы пишут по-русски («ПР», «Компромисс», с опечатками),
 * а ScoreCard хранит коды движка («PR», «compromising»). Сравнивать можно только после приведения.
 */
type CategoryEntry = { code: string; title: string; test: (value: string) => boolean };

const MOTIVATION: ReadonlyArray<CategoryEntry> = [
  { code: "PR", title: "ПР", test: (v) => v === "ПР" || v === "PR" || v.startsWith("ПРОФ") },
  { code: "IN", title: "ИН", test: (v) => v === "ИН" || v === "IN" || v.startsWith("ИНСТР") },
  { code: "PA", title: "ПА", test: (v) => v === "ПА" || v === "PA" || v.startsWith("ПАТР") },
  { code: "HO", title: "ХО", test: (v) => v === "ХО" || v === "HO" || v === "XO" || v.startsWith("ХОЗ") },
  {
    code: "ST",
    title: "ЛЮ",
    test: (v) => v === "ЛЮ" || v === "ST" || v === "LU" || v.startsWith("ЛЮМ") || v.startsWith("ИЗБЕГ"),
  },
];

/** Полные названия типов мотивации для текста отчёта (не для бланка). */
const MOTIVATION_REPORT_TITLE: Record<string, string> = {
  PR: "профессиональный",
  IN: "инструментальный",
  PA: "патриотический",
  HO: "хозяйский",
  ST: "люмпенский",
};

const CONFLICT: ReadonlyArray<CategoryEntry> = [
  {
    code: "competing",
    title: "Соперничество",
    test: (v) => v === "COMPETING" || v.startsWith("СОПЕР") || v.startsWith("КОНКУР"),
  },
  {
    code: "collaborating",
    title: "Сотрудничество",
    test: (v) => v === "COLLABORATING" || v.startsWith("СОТРУД"),
  },
  {
    code: "compromising",
    title: "Компромисс",
    test: (v) => v === "COMPROMISING" || v.startsWith("КОМПРОМ"),
  },
  { code: "avoiding", title: "Избегание", test: (v) => v === "AVOIDING" || v.startsWith("ИЗБЕГ") },
  {
    code: "accommodating",
    title: "Приспособление",
    test: (v) => v === "ACCOMMODATING" || v.startsWith("ПРИСПОС") || v.startsWith("УСТУП"),
  },
];

/** Подписи конфликта для текста отчёта (бланк оставляет «Приспособление»). */
const CONFLICT_REPORT_TITLE: Record<string, string> = {
  competing: "Соперничество",
  collaborating: "Сотрудничество",
  compromising: "Компромисс",
  avoiding: "Избегание",
  accommodating: "Уступчивость",
};

export const ALL_MOTIVATION_TITLES: ReadonlyArray<string> = MOTIVATION.map((row) => row.title);

function _find(evidence: string, raw: string): { code: string; title: string } | null {
  const value = raw.trim().toUpperCase();
  if (!value) {
    return null;
  }
  if (evidence.startsWith("gerchikov.")) {
    return MOTIVATION.find((row) => row.test(value)) ?? null;
  }
  if (evidence === "thomas.dominant") {
    return CONFLICT.find((row) => row.test(value)) ?? null;
  }
  if (evidence === "keirsey.type") {
    return /^[EI][SN][TF][JP]$/.test(value) ? { code: value, title: value } : null;
  }
  return null;
}

/** Код для сравнения; нераспознанное значение возвращается как есть (в верхнем регистре). */
export function toEngineCategoryCode(evidence: string, raw: string): string {
  return _find(evidence, raw)?.code ?? raw.trim().toUpperCase();
}

/** Подпись для формы и выгрузки в бланк; null — значение не распознано. */
export function toBlankCategoryTitle(evidence: string, raw: string): string | null {
  return _find(evidence, raw)?.title ?? null;
}

/** Подпись для текста заключения / таблицы соответствия. */
export function toReportCategoryTitle(evidence: string, raw: string): string {
  const found = _find(evidence, raw);
  if (!found) {
    return raw.trim();
  }
  if (evidence.startsWith("gerchikov.")) {
    return MOTIVATION_REPORT_TITLE[found.code] ?? found.title;
  }
  if (evidence === "thomas.dominant") {
    return CONFLICT_REPORT_TITLE[found.code] ?? found.title;
  }
  return found.title;
}
