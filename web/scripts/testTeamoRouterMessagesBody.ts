/**
 * Сборка тела Anthropic Messages для TeamoRouter.
 */
import assert from "node:assert/strict";

import {
  buildTeamoRouterMessagesBody,
  parseTeamoRouterErrorSnippet,
  parseTeamoRouterMessageText,
  teamoRouterMessagesUrl,
} from "../src/lib/llm/teamoRouterHttp";

const body = buildTeamoRouterMessagesBody({
  model: "claude-opus-5-5",
  maxTokens: 16000,
  effort: "low",
  messages: [
    { role: "system", content: "Ты эксперт." },
    { role: "user", content: "Ответь JSON" },
  ],
});

assert.equal(body.model, "claude-opus-5-5");
assert.equal(body.max_tokens, 16000);
assert.equal(body.system, "Ты эксперт.");
assert.deepEqual(body.messages, [{ role: "user", content: "Ответь JSON" }]);
assert.deepEqual(body.output_config, { effort: "low" });
assert.equal("temperature" in body, false);
assert.equal("thinking" in body, false);
assert.equal("response_format" in body, false);
assert.equal("max_completion_tokens" in body, false);

assert.equal(teamoRouterMessagesUrl().endsWith("/v1/messages"), true);

const text = parseTeamoRouterMessageText({
  content: [{ type: "text", text: "{\"ping\":\"ok\"}" }],
});
assert.equal(text, "{\"ping\":\"ok\"}");

const err = parseTeamoRouterErrorSnippet(
  JSON.stringify({
    error: { type: "model_not_supported", message: "Use messages API" },
    trace_id: "abc",
  })
);
assert.equal(err.hint, "model_not_supported");
assert.match(err.message, /trace_id=abc/);

console.log("testTeamoRouterMessagesBody: OK");
