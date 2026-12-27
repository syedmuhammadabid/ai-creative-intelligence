// Opt-in only. Calls the real adapter via localhost. Does not read or print response prose.
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { config } from "../src/config/env.js";
import { brief, goal } from "../src/docs.js";
import { analysisResult, conceptResult, report } from "../src/contracts.js";

if (existsSync(".env")) process.loadEnvFile();
const parsed = config.safeParse(process.env);
if (!parsed.success || parsed.data.AI_MODE !== "live")
  throw Error(
    "Set live mode, OpenAI provider, model and credential to run this paid evaluation.",
  );
const api = request(createApp(parsed.data));
const data = report.parse(
  (await api.get("/api/creatives/performance?platform=meta").expect(200)).body
    .data,
);
const ids = new Set(data.creatives.map((r) => r.creativeId));
const results = await Promise.allSettled([
  (async () => {
    const r = await api.post("/api/ai/analyze").send(goal).expect(200);
    const output = analysisResult.parse(r.body.data);
    assert.equal(output.metadata.mode, "live");
    assert.equal(output.metadata.promptVersion, "analysis-v3");
    assert.equal(output.insights.length, ids.size);
    for (const row of data.creatives) {
      const insight = output.insights.find(
        (i) => i.creativeId === row.creativeId,
      )!;
      const decision = output.budgetRecommendations.find(
        (i) => i.creativeId === row.creativeId,
      )!;
      assert.equal(insight.classification, row.classification);
      assert.equal(decision.currentSpend, row.spend);
      for (const item of [insight, decision])
        assert.deepEqual(item.evidence, { roas: row.roas, cpa: row.cpa });
    }
    return output.metadata;
  })(),
  (async () => {
    const r = await api
      .post("/api/ai/generate-concepts")
      .send(brief)
      .expect(200);
    const output = conceptResult.parse(r.body.data);
    assert.equal(output.metadata.mode, "live");
    assert.equal(output.metadata.promptVersion, "concepts-v3");
    assert.equal(output.concepts.length, brief.conceptCount);
    for (const concept of output.concepts) {
      assert.ok(concept.supportingCreativeIds.every((id) => ids.has(id)));
      assert.ok(concept.label.includes("not yet validated"));
    }
    return output.metadata;
  })(),
]);
for (const result of results) {
  if (result.status === "fulfilled") console.log(result.value);
  else {
    console.error(
      "Live check failed. Inspect request status and correlation ID in server logs.",
    );
    process.exitCode = 1;
  }
}
