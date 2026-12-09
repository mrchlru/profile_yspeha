import assert from "node:assert/strict";

import { loadEmployeeAssessmentMethodKnowledge } from "../src/lib/employeeAssessmentReport/knowledge/loadEmployeeAssessmentMethodKnowledge";
import { buildEmployeeAssessmentSystemPrompt } from "../src/lib/employeeAssessmentReport/knowledge/buildEmployeeAssessmentSystemPrompt";

const kb = loadEmployeeAssessmentMethodKnowledge();
assert.ok(kb.loaded.length >= 8, `loaded=${kb.loaded.length}`);
assert.ok(kb.text.includes("ПМ"), "rukavishnikov content");

const prompt = buildEmployeeAssessmentSystemPrompt(["rukavishnikov_burnout", "maslach_mbi"]);
assert.ok(prompt.text.includes("БАЗА ЗНАНИЙ"));
assert.ok(prompt.knowledgeLoaded.length === 2);

console.log("testMethodKnowledge: OK");