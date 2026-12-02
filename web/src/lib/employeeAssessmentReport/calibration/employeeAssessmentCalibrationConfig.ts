/**
 * Версия калибровочных порогов (этап 8). Меняется после прогона реальных сотрудников.
 */
export const EMPLOYEE_ASSESSMENT_CALIBRATION = {
  version: 1 as const,
  note:
    "Пороги fit и risk-rules пока по ТЗ по умолчанию. После появления профилей должностей и обратной связи HR — обновить версию.",
  fit: "positionFitConfig.POSITION_FIT_VERDICT_THRESHOLDS",
  risk_rules: "rules/riskRulesCatalog.RISK_RULES_VERSION",
} as const;