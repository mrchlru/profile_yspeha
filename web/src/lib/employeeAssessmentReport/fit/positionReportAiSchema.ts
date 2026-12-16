import { z } from "zod";

const textField = z.string().min(1).max(700);

export const positionReportAiSchema = z.object({
  summary: textField,
  verdict_note: textField,
  flaws: z
    .array(
      z.object({
        title: textField,
        short: textField,
        requirement_ids: z.array(z.string().min(1)).max(8),
        duty_refs: z.array(z.string().min(1)).max(8),
        data: textField,
        impact: textField,
        action: textField,
      })
    )
    .max(6),
  strengths: z
    .array(
      z.object({
        title: textField,
        text: textField,
        requirement_ids: z.array(z.string().min(1)).max(8),
      })
    )
    .max(4),
  conditions: z.array(textField).max(5),
  psych_state: textField,
  motivation: z.object({
    summary: textField,
    works: textField,
    not_works: textField,
    must: textField,
  }),
  missing: z
    .array(
      z.object({
        requirement_id: z.string().min(1),
        why: textField,
        what_to_pass: textField,
      })
    )
    .max(10),
});

export type PositionReportAiPayload = z.infer<typeof positionReportAiSchema>;