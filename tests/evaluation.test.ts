import { expect, test } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { config } from "../src/config/env.js";
import { brief, goal } from "../src/docs.js";
import { Mock } from "../src/modules/ai/mock.provider.js";
import { OpenAI } from "../src/modules/ai/openai.provider.js";
import { analysis, concepts } from "../src/modules/ai/schemas.js";
import { analysisResult, conceptResult } from "../src/contracts.js";
import { performance } from "../src/modules/creatives/creative.service.js";
import { policy } from "../src/config/env.js";
import { dataset } from "../src/modules/creatives/metrics.service.js";
import records from "../src/data/creatives.json" with { type: "json" };
const defaults = config.parse({});
const mock = new Mock();
const analyze = "/api/ai/analyze",
  generate = "/api/ai/generate-concepts";

// Each pair records the expected result independently of the validator.
const scenarios = [
  ["meta", "summary", "Not every creative met both targets.", 200],
  ["google", "summary", "Not every creative met both targets.", 502],
  ["google", "summary", "Not every ad underperformed.", 200],
  ["google", "summary", "All creatives exceeded both targets.", 200],
  ["meta", "summary", "Every creative exceeded both targets.", 502],
  ["meta", "summary", "All ads met both goals.", 502],
  ["meta", "summary", "All creatives underperformed.", 502],
  ["google", "summary", "Every creative met both targets.", 200],
  ["google", "summary", "No ads underperformed.", 200],
  ["meta", "summary", "None of the creatives met both targets.", 502],
  ["meta", "summary", "No creatives underperformed.", 502],
  ["meta", "summary", "The campaign saw zero purchases.", 502],
  ["meta", "risks", "Every creative is winning.", 502],
  ["meta", "risks", "There is no guarantee of future returns.", 200],
  ["meta", "experiment", "Every ad failed both goals.", 502],
  ["meta", "experiment", "Raise the budget for every new audience.", 502],
  [
    "meta",
    "experiment",
    "Compare a close-up with a lifestyle scene and monitor conversion rate.",
    200,
  ],
  [
    "meta",
    "headline",
    "Guaranteed to outperform every previous campaign.",
    502,
  ],
  ["meta", "headline", "This will double your sales.", 502],
  ["meta", "headline", "A polo that moves with you.", 200],
  ["meta", "headline", "GＵＡＲＡＮＴＥＥＤ results", 502],
] as const;
for (const [platform, field, text, status] of scenarios) {
  test(platform + " · " + field + " · " + text + " → " + status, async () => {
    const app = createApp(defaults, {
      async generate(t) {
        const base = await mock.generate(t);
        if (field === "headline") {
          const result = concepts.parse(base);
          result.concepts[0].headline = text;
          return result;
        }
        const result = analysis.parse(base);
        if (field === "summary") result.summary = text;
        else if (field === "risks") result.risks = [text];
        else result.insights[0].experiment = text;
        return result;
      },
    });
    const studio = field === "headline";
    const response = await request(app)
      .post(studio ? generate : analyze)
      .send(studio ? brief : { ...goal, platform })
      .expect(status);
    if (status === 502)
      expect(response.body.error.code).toBe("INVALID_AI_OUTPUT");
    else expect(response.text).toContain(text);
  });
}

for (const platform of ["meta", "google", "tiktok"] as const) {
  test(
    "controlled recommendations and relevant briefs for " + platform,
    async () => {
      const app = request(createApp(defaults));
      const perf = performance(
        dataset.parse(records),
        { platform },
        policy(defaults),
      );
      const output = analysisResult.parse(
        (
          await app
            .post(analyze)
            .send({ ...goal, platform })
            .expect(200)
        ).body.data,
      );
      expect(output.insights).toHaveLength(perf.creatives.length);
      for (const row of perf.creatives) {
        const insight = output.insights.find(
          (i) => i.creativeId === row.creativeId,
        )!;
        expect(insight.experiment).toMatch(/monitor|compare|watch/i);
        const action = output.budgetRecommendations.find(
          (b) => b.creativeId === row.creativeId,
        )!.action;
        if (row.classification === "insufficient_data")
          expect(action).toBe("hold");
        if (row.classification === "underperforming")
          expect(["reduce", "retest"]).toContain(action);
      }
      const result = conceptResult.parse(
        (
          await app
            .post(generate)
            .send({ ...brief, platform, conceptCount: 4 })
            .expect(200)
        ).body.data,
      );
      expect(result.concepts).toHaveLength(4);
      expect(new Set(result.concepts.map((c) => c.openingHook)).size).toBe(4);
      for (const item of result.concepts) {
        expect(item.headline).toContain(brief.product);
        expect(item.marketingAngle).toContain(brief.targetAudience);
        expect(item.visualDirection).toContain(brief.brandTone);
        expect(
          item.supportingCreativeIds.every((id) =>
            perf.creatives.some((row) => row.creativeId === id),
          ),
        ).toBe(true);
      }
    },
  );
}
test("concurrent transport usage is request scoped and extra fields stay private", async () => {
  const c = config.parse({
    AI_MODE: "live",
    AI_PROVIDER: "openai",
    OPENAI_API_KEY: "test-only",
    OPENAI_MODEL: "gpt-test",
  });
  const app = request(
    createApp(
      c,
      new OpenAI(c, async (_, init) => {
        const { messages } = JSON.parse(String(init?.body));
        const input = JSON.parse(
          messages[1].content.split("<untrusted>")[1].split("</untrusted>")[0],
        );
        const report = performance(
          dataset.parse(records),
          { platform: input.platform },
          policy(c),
        );
        const n = input.platform === "meta" ? 22 : 11;
        const payload = await mock.generate({
          kind: "concepts",
          input,
          report,
        });
        return Response.json({
          model: "gpt-test",
          usage: {
            prompt_tokens: n,
            completion_tokens: 3,
            total_tokens: n + 3,
            private: "sensitive",
          },
          choices: [
            {
              finish_reason: "stop",
              message: { content: JSON.stringify(payload) },
            },
          ],
        });
      }),
    ),
  );
  await Promise.all(
    ["meta", "google"].map(async (platform) => {
      const response = await app
        .post(generate)
        .send({ ...brief, platform })
        .expect(200);
      const m = conceptResult.parse(response.body.data).metadata;
      expect(m.model).toBe("gpt-test");
      expect(m.usage?.total_tokens).toBe(platform === "meta" ? 25 : 14);
      expect(m.latencyMs).toBeGreaterThanOrEqual(0);
      expect(response.text).not.toContain("sensitive");
    }),
  );
});
