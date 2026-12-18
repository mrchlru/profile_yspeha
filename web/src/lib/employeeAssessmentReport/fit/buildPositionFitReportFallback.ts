import type { PositionReportContext } from "@/lib/employeeAssessmentReport/fit/buildPositionReportContext";
import type { PositionReportAiPayload } from "@/lib/employeeAssessmentReport/fit/positionReportAiSchema";
import {
  qualityStatusKeyFromContextStatus,
  qualityStatusTemplate,
} from "@/lib/employeeAssessmentReport/qualityStatusTemplates";

/**
 * Шаблонный текст заключения без ИИ (ТЗ 5.5): тексты по качеству и статусу из словаря.
 */
export function buildPositionFitReportFallback(
  context: PositionReportContext
): PositionReportAiPayload {
  const flaws = context.requirements
    .filter((row) => row.status === "частично" || row.status === "не выполнено")
    .slice(0, 6)
    .map((row) => {
      const statusKey = qualityStatusKeyFromContextStatus(row.status) ?? "partial";
      const text = qualityStatusTemplate(row.quality, statusKey);
      return {
        title: text,
        short: text,
        requirement_ids: [row.id],
        duty_refs: [...row.duty_refs],
        data: row.result,
        impact: "Раздел «Что это значит для должности» формируется при ответе ИИ.",
        action: "Проверить на практике в течение 3 месяцев.",
      };
    });

  const strengths = context.requirements
    .filter((row) => row.status === "выполнено")
    .slice(0, 4)
    .map((row) => ({
      title: row.quality,
      text: qualityStatusTemplate(row.quality, "met"),
      requirement_ids: [row.id],
    }));

  const conditions: string[] = [];
  if (context.fit.verdict === "подходит с условиями" || !context.fit.final) {
    for (const miss of context.missing) {
      if (miss.type === "обязательное" || miss.type === "must") {
        conditions.push(`Получить данные: ${miss.quality}.`);
      }
    }
    if (conditions.length === 0) {
      conditions.push("Устранить отмеченные частичные соответствия в течение 6 месяцев.");
    }
  }

  const missing = context.missing.map((row) => ({
    requirement_id: row.requirement_id,
    why: "Показатель не оценивался.",
    what_to_pass: row.recommendation ?? row.quality,
  }));

  const summary =
    flaws.length === 0
      ? "Недостатков по требованиям должности не выявлено."
      : `Соответствие ${String(context.fit.percent ?? "—")}%: есть зоны доработки по требованиям должности.`;

  return {
    summary,
    verdict_note: `Вердикт: ${context.fit.verdict}${context.fit.final ? "" : " (не окончательный)"}.`,
    flaws,
    strengths,
    conditions,
    psych_state: "Оценка состояния основана на доступных показателях из контекста.",
    motivation: {
      summary: context.motivation?.leading ?? "Не определено",
      works: "Подобрать мотивацию по фактическим данным.",
      not_works: "Давить только на финансовую мотивацию без учёта профиля.",
      must: "Согласовать ожидания с руководителем в первые 2 недели.",
    },
    missing,
  };
}
