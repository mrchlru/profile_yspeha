/** Лимиты текстовых полей анкет и свободных ответов (схемы + UI maxLength). */

export const TEXT_LIMIT_SHORT = 200;
export const TEXT_LIMIT_MEDIUM = 500;
export const TEXT_LIMIT_LONG = 2000;
export const TEXT_LIMIT_KOT = 4000;
export const TEXT_LIMIT_AUDIT_FREE = 2000;

/**
 * Обрезает строку до лимита (вставка из буфера не должна ломать submit).
 */
export function clampTextToLimit(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }
  return value.slice(0, maxLength);
}
