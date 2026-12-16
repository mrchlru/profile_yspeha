import { z } from "zod";

import {
  anonymizeSessionRefForAi,
  scrubPersonalDataFromTextForAi,
} from "@/lib/employeeAssessmentReport/anonymizeSubjectForAi";
import type {
  PositionProfileV2,
  PositionRequirementV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { POSITION_FIT_PROMPT_VERSION_PROFILE } from "@/lib/llm/employeeAssessmentLlmConfig";
import type { PositionFitLlmCallMeta } from "@/lib/llm/positionFitLlmTypes";
import { runPositionFitLlmJsonCall } from "@/lib/llm/positionFitLlmCompletion";
import { formatPositionEvidenceDictionaryForPrompt } from "@/lib/positionProfiles/positionEvidenceDictionary";
import { ensureBaseStopFactors } from "@/lib/positionProfiles/positionProfileDefaults";

const draftSchema = z.object({
  goal: z.string().min(10),
  duty_groups: z
    .array(
      z.object({
        id: z.string().min(1),
        title: z.string().min(1),
        items: z.array(z.string().min(1)).min(1),
      })
    )
    .min(1),
  requirements: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        evidence: z.string().nullable(),
        op: z.string().optional(),
        value: z.union([z.string(), z.number()]).optional(),
        type: z.enum(["must", "desired"]),
        weight: z.number().int().min(1).max(3),
        duty_refs: z.array(z.string()).optional(),
        rationale: z.string().optional(),
        recommendation: z.string().optional(),
      })
    )
    .min(4),
  motivation_fit: z
    .object({
      preferred: z.array(z.string()),
      acceptable: z.array(z.string()),
      undesired: z.array(z.string()),
    })
    .optional(),
  form: z
    .object({
      age: z.string().optional(),
      sex: z.string().optional(),
      marital_status: z.string().optional(),
      education: z.string().optional(),
      experience: z.string().optional(),
      subsystem: z.string().optional(),
      manager: z.string().optional(),
      subordinates: z.string().optional(),
      interactions: z.string().optional(),
      work_character: z.string().optional(),
      competencies: z.string().optional(),
      profsb_experience_note: z.string().optional(),
      profsb_environment_note: z.string().optional(),
      profsb_education_note: z.string().optional(),
    })
    .optional(),
});

export type GeneratePositionProfileDraftResult =
  | { ok: true; profile: PositionProfileV2; llmMeta: PositionFitLlmCallMeta }
  | { ok: false; error: string };

/**
 * Вызов `position_profile_d`: черновик профиля из текста ДИ.
 */
export async function generatePositionProfileDraftWithLlm(input: {
  profileId: string;
  title: string;
  version: number;
  sourceText: string;
  sessionRef: string;
}): Promise<GeneratePositionProfileDraftResult> {
  const system = [
    "Ты составляешь профиль должности для HR-системы оценки персонала.",
    "Верни только JSON по схеме: goal, duty_groups, requirements, motivation_fit, form.",
    "form — поля бланка Excel (подсистема, руководитель, подчинённые, взаимодействия, характер труда, компетенции, опыт, образование, пояснения к шкалам Проф СБ); age/sex/marital_status — только если явно указаны в ДИ.",
    "Используй только evidence_id из словаря; для неметрических требований evidence=null.",
    "10–16 требований, 4–7 с type=must, веса 1–3, каждое требование ссылается на duty_refs.",
    "Словарь качеств:",
    formatPositionEvidenceDictionaryForPrompt(),
  ].join("\n");

  const safeSource = scrubPersonalDataFromTextForAi(input.sourceText);
  const user = `Должность: ${input.title}\n\nТекст должностной инструкции:\n${safeSource}`;

  const llm = await runPositionFitLlmJsonCall({
    call: "position_profile_d",
    promptVersion: POSITION_FIT_PROMPT_VERSION_PROFILE,
    sessionRef: anonymizeSessionRefForAi(input.sessionRef),
    logKind: "position_profile_d",
    responseFormat: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    parseJson: (text) => {
      try {
        const parsed = draftSchema.safeParse(JSON.parse(text));
        if (!parsed.success) {
          return { ok: false, error: parsed.error.message };
        }
        const requirements: PositionRequirementV2[] = parsed.data.requirements.map((req) => ({
          id: req.id,
          label: req.label,
          evidence: req.evidence,
          type: req.type,
          weight: req.weight,
          ...(req.op !== undefined ? { op: req.op as PositionRequirementV2["op"] } : {}),
          ...(req.value !== undefined ? { value: req.value } : {}),
          ...(req.duty_refs !== undefined ? { duty_refs: req.duty_refs } : {}),
          ...(req.rationale !== undefined ? { rationale: req.rationale } : {}),
          ...(req.recommendation !== undefined ? { recommendation: req.recommendation } : {}),
        }));
        const profile: PositionProfileV2 = ensureBaseStopFactors({
          id: input.profileId,
          version: input.version,
          title: input.title,
          goal: parsed.data.goal,
          duty_groups: parsed.data.duty_groups,
          requirements,
          stop_factors: [],
          motivation_fit: parsed.data.motivation_fit ?? {
            preferred: [],
            acceptable: [],
            undesired: [],
          },
          ...(parsed.data.form ? { form: parsed.data.form } : {}),
        });
        return { ok: true, data: profile };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Невалидный JSON",
        };
      }
    },
  });

  if (!llm.ok) {
    return { ok: false, error: llm.error };
  }
  return { ok: true, profile: llm.data, llmMeta: llm.meta };
}