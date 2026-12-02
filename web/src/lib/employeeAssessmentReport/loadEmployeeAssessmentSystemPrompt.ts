import { readFileSync } from "node:fs";
import path from "node:path";

import { EMPLOYEE_ASSESSMENT_PROMPT_VERSION } from "@/lib/llm/employeeAssessmentLlmConfig";

const PROMPT_FILE = "report.system.v1.md";

/**
 * Загружает системный промпт вызова A (ТЗ §8). Только server-side.
 */
export function loadEmployeeAssessmentAnalysisSystemPrompt(): {
  version: typeof EMPLOYEE_ASSESSMENT_PROMPT_VERSION;
  text: string;
} {
  const filePath = path.join(
    process.cwd(),
    "src",
    "lib",
    "employeeAssessmentReport",
    "prompts",
    PROMPT_FILE
  );
  const text = readFileSync(filePath, "utf-8").trim();
  return { version: EMPLOYEE_ASSESSMENT_PROMPT_VERSION, text };
}