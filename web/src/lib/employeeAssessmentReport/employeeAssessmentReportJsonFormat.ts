/**
 * Формат ответа LLM до полной json_schema (этап 4–5 ТЗ).
 * Сейчас — json_object; при переходе на strict schema — заменить в одном месте.
 */
export const EMPLOYEE_ASSESSMENT_AI_RESPONSE_FORMAT = {
  type: "json_object" as const,
};