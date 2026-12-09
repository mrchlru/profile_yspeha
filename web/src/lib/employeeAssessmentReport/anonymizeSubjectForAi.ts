/**
 * Минимизация ПДн для LLM (ТЗ §11): инициалы без даты рождения и кода доступа.
 */
export function anonymizeDisplayNameForAi(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "Сотрудник";
  }
  if (parts.length === 1) {
    return parts[0] ?? "Сотрудник";
  }
  const lastName = parts[0] ?? "";
  const firstInitial = (parts[1] ?? "").charAt(0);
  if (!firstInitial) {
    return lastName;
  }
  return `${lastName} ${firstInitial}.`;
}