/**
 * Запреты ТЗ 5.4 для текста заключения.
 * Method/hedge — вычищаем в repair; content — жёсткий отказ.
 */

/** Методики и смягчители: убираем из текста, отчёт можно сохранить. */
export const POSITION_REPORT_SCRUB_FRAGMENTS = [
  "кэттелл",
  "cfit",
  "mbi",
  "кос",
  "ипв",
  "изр",
  "роттер",
  "герчиков",
  "рукавишников",
  "томас",
  "килманн",
  "возможно",
  "вероятно",
  "может быть",
  "не исключено",
  "скорее всего",
  "предположительно",
] as const;

/** Смысловые запреты: после scrub всё ещё стоп. */
export const POSITION_REPORT_HARD_FAIL_FRAGMENTS = [
  "тревожност",
  "саботаж",
  "диагноз",
] as const;

export const POSITION_REPORT_ALL_STOP_FRAGMENTS = [
  ...POSITION_REPORT_SCRUB_FRAGMENTS,
  ...POSITION_REPORT_HARD_FAIL_FRAGMENTS,
] as const;
