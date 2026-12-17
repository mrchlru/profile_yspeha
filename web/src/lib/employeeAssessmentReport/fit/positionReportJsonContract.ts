/**
 * Контракт JSON для заключения о должности — в user-промпт, чтобы Claude не
 * подменял поля (строки вместо объектов и т.п.).
 */
export const POSITION_REPORT_JSON_CONTRACT = `Верни один JSON-объект строго с этими полями и типами (другие имена запрещены):
{
  "summary": "string",
  "verdict_note": "string",
  "flaws": [
    {
      "title": "string",
      "short": "string",
      "requirement_ids": ["id"],
      "duty_refs": ["id"],
      "data": "string",
      "impact": "string",
      "action": "string"
    }
  ],
  "strengths": [
    { "title": "string", "text": "string", "requirement_ids": ["id"] }
  ],
  "conditions": ["string"],
  "psych_state": "string",
  "motivation": {
    "summary": "string",
    "works": "string",
    "not_works": "string",
    "must": "string"
  },
  "missing": [
    { "requirement_id": "id", "why": "string", "what_to_pass": "string" }
  ]
}
Правила: strengths — массив объектов (не строк), максимум 4; missing — массив объектов (не строк); flaws[].title/short/data/impact/action — строки; flaws[].requirement_ids и duty_refs — массивы строк.`;
