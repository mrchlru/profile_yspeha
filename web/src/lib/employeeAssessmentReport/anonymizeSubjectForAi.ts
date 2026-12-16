/**
 * Минимизация ПДн для LLM (ТЗ §11 / этап 5): инициалы без даты рождения и кода доступа.
 * В логах и запросах к модели — только sessionRef без ФИО.
 */

/** Фамилия и инициал имени; остальное отбрасывается. */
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

/**
 * Реф для логов/LLM: UUID/cuid оставляем, из folderKey с ФИО берём короткий хеш-хвост.
 */
export function anonymizeSessionRefForAi(sessionRef: string): string {
  const trimmed = sessionRef.trim();
  if (!trimmed) {
    return "session";
  }
  if (/^[0-9a-f-]{8,}$/i.test(trimmed) || /^c[a-z0-9]{20,}$/i.test(trimmed)) {
    return trimmed.slice(0, 48);
  }
  if (trimmed.includes("|") || trimmed.includes("/") || /\s/.test(trimmed)) {
    return `ref_${_shortHash(trimmed)}`;
  }
  if (trimmed.length > 64) {
    return `ref_${_shortHash(trimmed)}`;
  }
  return trimmed;
}

/** Убирает e-mail, телефоны и даты ДД.ММ.ГГГГ из произвольного текста перед LLM. */
export function scrubPersonalDataFromTextForAi(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/(?:\+?\d[\d\s()-]{8,}\d)/g, "[phone]")
    .replace(/\b\d{2}[./]\d{2}[./]\d{4}\b/g, "[date]");
}

function _shortHash(value: string): string {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
