/**
 * Строит стабильный slug профиля из названия должности.
 */
export function buildPositionProfileSlug(title: string): string {
  const normalized = title
    .trim()
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-z0-9а-я]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
  return normalized.length > 0 ? normalized : `position_${String(Date.now())}`;
}