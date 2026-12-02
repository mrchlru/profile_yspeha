import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

import type { AssessmentMethodId } from "@/lib/employeeAssessmentReport/scorecard/methodsRegistry";

export const METHOD_KNOWLEDGE_VERSION = 1 as const;

const KNOWLEDGE_DIR = path.join(
  process.cwd(),
  "src",
  "lib",
  "employeeAssessmentReport",
  "knowledge",
  "methods"
);

const DEFAULT_METHOD_FILES: ReadonlyArray<AssessmentMethodId> = [
  "rukavishnikov_burnout",
  "maslach_mbi",
  "kos_communicative_organizational",
  "gerchikov_motivation",
  "thomas_kilmann",
  "rotter_locus",
  "schubert_risk",
  "jenkins_type_a",
];

/**
 * Загружает markdown-базу знаний по методикам (ТЗ §4, этап 3).
 */
export function loadEmployeeAssessmentMethodKnowledge(
  methodIds: ReadonlyArray<string> = DEFAULT_METHOD_FILES
): { version: typeof METHOD_KNOWLEDGE_VERSION; text: string; loaded: string[] } {
  const loaded: string[] = [];
  const parts: string[] = [];

  for (const id of methodIds) {
    const filePath = path.join(KNOWLEDGE_DIR, `${id}.md`);
    if (!existsSync(filePath)) {
      continue;
    }
    const body = readFileSync(filePath, "utf-8").trim();
    if (body.length === 0) {
      continue;
    }
    loaded.push(id);
    parts.push(`<!-- method:${id} -->\n${body}`);
  }

  return {
    version: METHOD_KNOWLEDGE_VERSION,
    text: parts.join("\n\n---\n\n"),
    loaded,
  };
}