import { readFileSync } from "fs";
import path from "path";

export const EMPLOYEE_ASSESSMENT_CONSISTENCY_PROMPT_VERSION = "consistency.system.v1" as const;

/**
 * Системный промпт вызова C (аудит согласованности).
 */
export function loadEmployeeAssessmentConsistencySystemPrompt(): {
  text: string;
  version: typeof EMPLOYEE_ASSESSMENT_CONSISTENCY_PROMPT_VERSION;
} {
  const filePath = path.join(
    process.cwd(),
    "src/lib/employeeAssessmentReport/prompts",
    "consistency.system.v1.md"
  );
  return {
    text: readFileSync(filePath, "utf8"),
    version: EMPLOYEE_ASSESSMENT_CONSISTENCY_PROMPT_VERSION,
  };
}