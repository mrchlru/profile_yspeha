/**
 * Strict JSON schema для OpenAI (вызов A). Claude через OpenRouter — тот же контракт.
 */
export const EMPLOYEE_ASSESSMENT_AI_JSON_SCHEMA = {
  name: "employee_assessment_ai_report",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      constructs: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            construct_id: { type: "string" },
            verdict: { type: "string" },
            level: { type: "string" },
            sources: { type: "array", items: { type: "string" } },
            divergence: { type: "string", enum: ["none", "explained"] },
            confidence: { type: "string", enum: ["high", "medium", "low"] },
          },
          required: ["construct_id", "verdict", "level", "sources", "divergence", "confidence"],
        },
      },
      summary: {
        type: "object",
        additionalProperties: false,
        properties: {
          verdict: { type: "string" },
          recommendation: {
            type: "string",
            enum: ["recommended", "conditional", "not_recommended"],
          },
          recommendation_conditions: { type: "array", items: { type: "string" } },
          top_strengths: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                text: { type: "string" },
                evidence: { type: "array", items: { type: "string" } },
              },
              required: ["text", "evidence"],
            },
          },
          top_risks: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                risk_id: { type: "string" },
                text: { type: "string" },
              },
              required: ["risk_id", "text"],
            },
          },
          axes: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                axis: { type: "string" },
                comment: { type: "string" },
                evidence: { type: "array", items: { type: "string" } },
              },
              required: ["axis", "comment", "evidence"],
            },
          },
        },
        required: [
          "verdict",
          "recommendation",
          "recommendation_conditions",
          "top_strengths",
          "top_risks",
          "axes",
        ],
      },
      method_sections: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            method_id: { type: "string" },
            interpretation: { type: "string" },
            work_predictions: { type: "array", items: { type: "string" } },
            confidence: { type: "string", enum: ["high", "medium", "low"] },
            evidence: { type: "array", items: { type: "string" } },
          },
          required: ["method_id", "interpretation", "work_predictions", "confidence", "evidence"],
        },
      },
      portrait: {
        type: "object",
        additionalProperties: false,
        properties: {
          who: { type: "string" },
          drivers: { type: "string" },
          work_style: { type: "string" },
          communication_conflict: { type: "string" },
          under_pressure: { type: "string" },
          evidence: { type: "array", items: { type: "string" } },
        },
        required: [
          "who",
          "drivers",
          "work_style",
          "communication_conflict",
          "under_pressure",
          "evidence",
        ],
      },
      risks: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            risk_id: { type: "string" },
            level: { type: "string" },
            level_adjustment: { type: "number", enum: [-1, 0, 1] },
            manifestation: { type: "string" },
            how_to_verify: { type: "string" },
            mitigation: { type: "string" },
            evidence: { type: "array", items: { type: "string" } },
          },
          required: [
            "risk_id",
            "level",
            "level_adjustment",
            "manifestation",
            "how_to_verify",
            "mitigation",
            "evidence",
          ],
        },
      },
      manager_recommendations: {
        type: "object",
        additionalProperties: false,
        properties: {
          motivate: { type: "array", items: { type: "string" } },
          do_not_use: { type: "array", items: { type: "string" } },
          control: { type: "array", items: { type: "string" } },
          avoid: { type: "array", items: { type: "string" } },
        },
        required: ["motivate", "do_not_use", "control", "avoid"],
      },
      interview_questions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            question: { type: "string" },
            checks: { type: "string" },
            red_flag_answer: { type: "string" },
          },
          required: ["question", "checks", "red_flag_answer"],
        },
      },
      dynamics_comment: { type: ["string", "null"] },
      data_limitations: { type: "array", items: { type: "string" } },
    },
    required: [
      "constructs",
      "summary",
      "method_sections",
      "portrait",
      "risks",
      "manager_recommendations",
      "interview_questions",
      "dynamics_comment",
      "data_limitations",
    ],
  },
} as const;

export const EMPLOYEE_ASSESSMENT_AI_OPENAI_RESPONSE_FORMAT = {
  type: "json_schema" as const,
  json_schema: EMPLOYEE_ASSESSMENT_AI_JSON_SCHEMA,
};