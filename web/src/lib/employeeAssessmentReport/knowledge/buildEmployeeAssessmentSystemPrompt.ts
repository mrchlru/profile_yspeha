import { loadEmployeeAssessmentAnalysisSystemPrompt } from "@/lib/employeeAssessmentReport/loadEmployeeAssessmentSystemPrompt";
import { loadEmployeeAssessmentMethodKnowledge } from "@/lib/employeeAssessmentReport/knowledge/loadEmployeeAssessmentMethodKnowledge";

/**
 * Системный промпт вызова A: правила + база знаний по методикам.
 */
export function buildEmployeeAssessmentSystemPrompt(
  methodIds: ReadonlyArray<string>
): {
  promptVersion: string;
  knowledgeVersion: number;
  text: string;
  knowledgeLoaded: string[];
} {
  const base = loadEmployeeAssessmentAnalysisSystemPrompt();
  const knowledge = loadEmployeeAssessmentMethodKnowledge(methodIds);

  const text =
    knowledge.text.length > 0
      ? `${base.text}\n\n## БАЗА ЗНАНИЙ МЕТОДИК (версия ${knowledge.version})\n\n${knowledge.text}`
      : base.text;

  return {
    promptVersion: base.version,
    knowledgeVersion: knowledge.version,
    text,
    knowledgeLoaded: knowledge.loaded,
  };
}