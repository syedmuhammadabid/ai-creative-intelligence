// Opt-in only. Calls the real adapter via localhost. Does not print response prose.
import { existsSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { config } from "../src/config/env.js";
import { brief, goal } from "../src/docs.js";
import { analysisResult, conceptResult, report } from "../src/contracts.js";

if (existsSync(".env")) process.loadEnvFile();
const capture = process.argv.includes("--capture");
const running = process.argv.includes("--running");
function localApp() {
  const parsed = config.safeParse(process.env);
  if (!parsed.success || parsed.data.AI_MODE !== "live")
    throw Error(
      "Set live mode, OpenAI provider, model and credential to run this paid evaluation.",
    );
  return createApp(parsed.data);
}
const api = request(capture || running ? "http://127.0.0.1:32871" : localApp());
const data = report.parse(
  (await api.get("/api/creatives/performance?platform=meta").expect(200)).body
    .data,
);
const ids = new Set(data.creatives.map((r) => r.creativeId));
const results = await Promise.allSettled([
  (async () => {
    const r = await api
      .post("/api/ai/analyze")
      .send(goal)
      .expect((r) => {
        if (r.status !== 200)
          throw Object.assign(new Error("HTTP failure"), { status: r.status });
      });
    const output = analysisResult.parse(r.body.data);
    assert.equal(output.metadata.mode, "live");
    assert.equal(output.metadata.promptVersion, "analysis-v3");
    assert.equal(output.insights.length, ids.size);
    assert.equal(output.budgetRecommendations.length, ids.size);
    for (const row of data.creatives) {
      const insight = output.insights.find(
        (i) => i.creativeId === row.creativeId,
      )!;
      const decision = output.budgetRecommendations.find(
        (i) => i.creativeId === row.creativeId,
      )!;
      assert.equal(insight.classification, row.classification);
      assert.equal(decision.priority, insight.priority);
      assert.equal(decision.currentSpend, row.spend);
      for (const item of [insight, decision])
        assert.deepEqual(item.evidence, { roas: row.roas, cpa: row.cpa });
    }
    return { metadata: output.metadata, body: r.body };
  })(),
  (async () => {
    const r = await api
      .post("/api/ai/generate-concepts")
      .send(brief)
      .expect((r) => {
        if (r.status !== 200)
          throw Object.assign(new Error("HTTP failure"), { status: r.status });
      });
    const output = conceptResult.parse(r.body.data);
    assert.equal(output.metadata.mode, "live");
    assert.equal(output.metadata.promptVersion, "concepts-v3");
    assert.equal(output.concepts.length, brief.conceptCount);
    for (const concept of output.concepts) {
      assert.ok(concept.supportingCreativeIds.every((id) => ids.has(id)));
      assert.ok(concept.label.includes("not yet validated"));
    }
    return { metadata: output.metadata, body: r.body };
  })(),
]);
for (const [index, result] of results.entries()) {
  const endpoint = index === 0 ? "analysis" : "concepts";
  if (result.status === "fulfilled")
    console.log(endpoint, 200, JSON.stringify(result.value.metadata));
  else {
    console.error(
      endpoint,
      "HTTP status",
      result.reason.status ??
        result.reason.response?.status ??
        "validation failed",
    );
    console.error(
      "Live check failed. Inspect request status and correlation ID in server logs.",
    );
    process.exitCode = 1;
  }
}

const [analysisCheck, conceptCheck] = results;
if (
  capture &&
  analysisCheck.status === "fulfilled" &&
  conceptCheck.status === "fulfilled"
) {
  for (const [name, body] of Object.entries({
    analysis: analysisCheck.value.body,
    concepts: conceptCheck.value.body,
  })) {
    writeFileSync(
      "samples/" + name + ".live.json",
      JSON.stringify(body, null, 2) + "\n",
    );
  }
}
