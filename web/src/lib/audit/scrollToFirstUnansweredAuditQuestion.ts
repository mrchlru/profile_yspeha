/**
 * Маркер незаполненного вопроса в списках аудита / скрининга.
 * Кнопка «Завершить» ищет первый элемент с этим атрибутом и скроллит к нему.
 */
export const AUDIT_UNANSWERED_ATTR = "data-audit-unanswered";

const HIGHLIGHT_CLASS = "ring-2";
const HIGHLIGHT_COLOR_CLASS = "ring-red-500";
const HIGHLIGHT_MS = 2200;

/**
 * Скроллит к первому незаполненному вопросу внутри контейнера и кратко подсвечивает его.
 * Возвращает `true`, если цель найдена.
 */
export function scrollToFirstUnansweredAuditQuestion(
  root: ParentNode | null
): boolean {
  if (root === null) {
    return false;
  }
  const target = root.querySelector<HTMLElement>(
    `[${AUDIT_UNANSWERED_ATTR}="true"]`
  );
  if (target === null) {
    return false;
  }
  target.scrollIntoView({ behavior: "smooth", block: "center" });
  target.classList.add(HIGHLIGHT_CLASS, HIGHLIGHT_COLOR_CLASS);
  window.setTimeout(() => {
    target.classList.remove(HIGHLIGHT_CLASS, HIGHLIGHT_COLOR_CLASS);
  }, HIGHLIGHT_MS);
  return true;
}
