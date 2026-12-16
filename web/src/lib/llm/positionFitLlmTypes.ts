import type { PositionFitLlmCall } from "@/lib/llm/employeeAssessmentLlmConfig";

/** Метаданные одного LLM-вызова заключения о должности (ТЗ этап 1.5). */
export type PositionFitLlmCallMeta = {
  call: PositionFitLlmCall;
  model: string;
  promptVersion: string;
  promptTokens: number | null;
  completionTokens: number | null;
  durationMs: number;
  status: "ok" | "error";
  httpStatus: number | null;
  error: string | null;
};