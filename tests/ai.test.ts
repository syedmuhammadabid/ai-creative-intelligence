import { test, expect, vi } from "vitest";
import { OpenAI } from "../src/modules/ai/openai.provider.js";
import { Mock } from "../src/modules/ai/mock.provider.js";
import {
  analysis,
  analysisInput,
  conceptInput,
} from "../src/modules/ai/schemas.js";
import { generate } from "../src/modules/ai/ai.service.js";
import { messages } from "../src/modules/ai/prompt.builder.js";
import type { Task } from "../src/modules/ai/ai.provider.js";
import { config, policy } from "../src/config/env.js";
import { dataset } from "../src/modules/creatives/metrics.service.js";
import data from "../src/data/creatives.json" with { type: "json" };
import { performance } from "../src/modules/creatives/creative.service.js";
import { goal, brief } from "../src/docs.js";
const c = config.parse({
  AI_MODE: "live",
  AI_PROVIDER: "openai",
  OPENAI_MODEL: "test",
  OPENAI_API_KEY: "sentinel",
});
const report = performance(
  dataset.parse(data),
  { platform: "meta" },
  policy(c),
);
const task: Task = {
  kind: "analysis",
  report,
  input: analysisInput.parse(goal),
};
const ideas: Task = {
  kind: "concepts",
  report,
  input: conceptInput(10).parse(brief),
};
const mock = new Mock();
const proposal = {
  summary: "Review mixed acquisition results.",
  risks: ["Historical results may change."],
  decisions: ["hold", "reduce", "scale", "wait", "protect"].map(
    (optionId, i) => ({
      optionId,
      experiment: "Compare a new opening with a control and monitor CPA.",
      creativeId: report.creatives[i].creativeId,
      priority: "medium",
      confidence: "low",
    }),
  ),
};
function envelope(value: unknown) {
  return Response.json({
    choices: [
      { finish_reason: "stop", message: { content: JSON.stringify(value) } },
    ],
  });
}
const check = (output: unknown, t: Task = task) =>
  expect(
    generate(t, { generate: async () => output }, "live", 2),
  ).rejects.toMatchObject({ status: 502 });
test("reject unsupported claims", async () => {
  const original = analysis.parse(await mock.generate(task));
  for (const patch of [
    { creativeId: "CR-003" },
    { classification: "average" },
    { evidence: { roas: 999, cpa: 15 } },
    { recommendation: "Increase by 50%" },
    { observation: "See CR-999" },
  ]) {
    const copy = structuredClone(original);
    Object.assign(copy.insights[0], patch);
    await check(copy);
  }
  for (const patch of [{ currentSpend: 4 }, { action: "gradual_test" }]) {
    const copy = structuredClone(original);
    Object.assign(copy.budgetRecommendations[1], patch);
    await check(copy);
  }
  await check({ ...original, insights: [] });
  await check({ ...original, insights: original.insights.slice(1) });
  await check(null);
  const result = await mock.generate(ideas);
  if (!("concepts" in result) || !result.concepts) throw Error();
  await check({}, ideas);
  await check({ concepts: [result.concepts[0]] }, ideas);
  result.concepts[0].supportingCreativeIds = ["CR-999"];
  await check(result, ideas);
});
test("isolated context and strict transport", async () => {
  for (const t of [ideas, task]) {
    const [system, user] = messages(t);
    expect(system.content).toContain("untrusted");
    expect(user.content).toContain("<untrusted>");
    expect(user.content).not.toContain("sentinel");
    expect(user.content).not.toContain("CR-003");
  }

  const provider = new OpenAI(c, async (_, init) => {
    const body = JSON.parse(String(init?.body));
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.messages).toEqual(messages(task));
    expect(
      body.response_format.json_schema.schema.properties.decisions,
    ).toBeDefined();
    return envelope(proposal);
  });
  const result = await generate(task, provider, "live", 2);
  if (!("insights" in result)) throw Error("Expected analysis");
  expect(result.insights?.[0]).toMatchObject({
    creativeId: "CR-001",
    classification: "winning",
    evidence: { roas: 5.6, cpa: 15 },
  });
  expect(result.budgetRecommendations?.[0].action).toBe("hold");
  expect(result.insights?.[3].evidence.cpa).toBeNull();
});
test("bounded retries", async () => {
  const wait = vi.fn(async () => {});
  for (const status of [429, 500, 401, 400]) {
    wait.mockClear();
    const send = vi.fn(async () => new Response("", { status }));
    await expect(
      new OpenAI(c, send, wait).generate(task, analysis),
    ).rejects.toMatchObject({ status: 503 });
    expect(send).toHaveBeenCalledTimes(
      status === 429 || status === 500 ? 3 : 1,
    );
    if (status === 429) expect(wait.mock.calls).toEqual([[300], [600]]);
  }
  for (const name of ["TimeoutError", "TypeError"]) {
    await expect(
      new OpenAI(
        c,
        async () => {
          throw new DOMException("private", name);
        },
        wait,
      ).generate(task, analysis),
    ).rejects.toMatchObject({ status: name === "TimeoutError" ? 504 : 503 });
  }
});
test("invalid upstream payloads", async () => {
  for (const body of [
    JSON.stringify({
      choices: [{ finish_reason: "stop", message: { content: null } }],
    }),
    "",
    "{}",
    JSON.stringify({
      choices: [{ finish_reason: "stop", message: { content: "oops" } }],
    }),
  ]) {
    await expect(
      new OpenAI(c, async () => new Response(body)).generate(task, analysis),
    ).rejects.toMatchObject({ status: 502 });
  }
});
test("respects Retry-After and recovers on the last attempt", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      new Response(null, { status: 429, headers: { "Retry-After": "2" } }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 408 }))
    .mockResolvedValueOnce(envelope(proposal));
  const wait = vi.fn(async () => {});
  const result = analysis.parse(
    await new OpenAI(c, send, wait).generate(task, analysis),
  );
  expect(result.summary).toBe(proposal.summary);
  expect(wait.mock.calls).toEqual([[2000], [600]]);
});
test("declines excessive provider delays without another request", async () => {
  const send = vi.fn(
    async () =>
      new Response(null, { status: 429, headers: { "Retry-After": "6" } }),
  );
  const wait = vi.fn(async () => {});
  await expect(
    new OpenAI(c, send, wait).generate(task, analysis),
  ).rejects.toMatchObject({ status: 503 });
  expect(send).toHaveBeenCalledTimes(1);
  expect(wait).not.toHaveBeenCalled();
});
test("Retry-After honors HTTP dates and falls back only for invalid headers", async () => {
  const now = Date.UTC(2026, 10, 1);
  const clock = vi.spyOn(Date, "now").mockReturnValue(now);
  try {
    const limited = (value: string) =>
      new Response(null, { status: 429, headers: { "Retry-After": value } });
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(limited(new Date(now + 5000).toUTCString()))
      .mockResolvedValueOnce(limited("invalid date"))
      .mockResolvedValueOnce(envelope(proposal));
    const wait = vi.fn(async () => {});
    await new OpenAI(c, send, wait).generate(task, analysis);
    expect(wait.mock.calls).toEqual([[5000], [600]]);
    const refusal = vi.fn(async () =>
      Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: { refusal: "declined", content: "{}" },
          },
        ],
      }),
    );
    await expect(
      generate(task, new OpenAI(c, refusal), "live", 2),
    ).rejects.toMatchObject({ status: 502 });
    expect(refusal).toHaveBeenCalledTimes(1);
    const blocked = vi.fn(async () =>
      limited(new Date(now + 60000).toUTCString()),
    );
    await expect(
      new OpenAI(c, blocked, wait).generate(task, analysis),
    ).rejects.toMatchObject({ status: 503 });
    expect(blocked).toHaveBeenCalledTimes(1);
  } finally {
    clock.mockRestore();
  }
});
test("extended mock briefs stay distinct without a winning creative or unsupported claims", async () => {
  const input = conceptInput(20).parse({
    ...brief,
    conceptCount: 20,
    objective: "Raise ROAS by 50%",
    product: "Guaranteed profit",
  });
  const limited = performance(dataset.parse([data[1]]), {}, policy(c));
  const result = await generate(
    { kind: "concepts", input, report: limited },
    mock,
    "mock",
    2,
  );
  if (!("concepts" in result) || !result.concepts)
    throw Error("Expected concepts");
  expect(new Set(result.concepts.map((item) => item.title)).size).toBe(20);
  expect(result.concepts[10].supportingCreativeIds).toEqual(["CR-002"]);
  expect(result.concepts[10].openingHook).not.toBe(
    result.concepts[0].openingHook,
  );
  expect(JSON.stringify(result)).not.toMatch(/50%|guaranteed profit/i);
});
test("the live wire contract rejects injected metrics, unknown IDs and forbidden strategies", async () => {
  for (const patch of [
    { roas: 999 },
    { creativeId: "CR-999" },
    { optionId: "reduce" },
  ]) {
    const bad = structuredClone(proposal);
    Object.assign(bad.decisions[0], patch);
    await expect(
      generate(task, new OpenAI(c, async () => envelope(bad)), "live", 2),
    ).rejects.toMatchObject({ status: 502 });
  }
  const output = await mock.generate(ideas);
  const result = await generate(
    ideas,
    new OpenAI(c, async () => envelope(output)),
    "live",
    2,
  );
  expect(result.concepts?.[0].supportingCreativeIds).toContain("CR-001");
});

test("regenerate a rejected experiment once without echoing its contents", async () => {
  const bad = structuredClone(proposal);
  bad.decisions[0].experiment =
    "Compare private-marker using return on ad spend.";
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(envelope(bad))
    .mockResolvedValueOnce(envelope(proposal));
  const result = await generate(task, new OpenAI(c, send), "live", 2);
  expect(result.metadata.attempts).toBe(2);
  const request = String(send.mock.calls[1][1]?.body);
  expect(request).toContain("decisions.experiment");
  expect(request).not.toContain("private-marker");
  expect("insights" in result && result.insights[0].experiment).toBe(
    proposal.decisions[0].experiment,
  );
});
test("concept recovery still rejects invented references and stops after one regeneration", async () => {
  const good = await mock.generate(ideas);
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(envelope({ concepts: [] }))
    .mockResolvedValueOnce(envelope(good));
  expect(
    (await generate(ideas, new OpenAI(c, send), "live", 2)).metadata.attempts,
  ).toBe(2);
  const bad = structuredClone(good) as {
    concepts: { supportingCreativeIds: string[] }[];
  };
  bad.concepts[0].supportingCreativeIds = ["CR-999"];
  const repeat = vi.fn(async () => envelope(bad));
  await expect(
    generate(ideas, new OpenAI(c, repeat), "live", 2),
  ).rejects.toMatchObject({ status: 502 });
  expect(repeat).toHaveBeenCalledTimes(2);
});
test("transport and validation share the cap and never regenerate a filtered answer", async () => {
  const offline = () => new Response(null, { status: 503 });
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(offline())
    .mockResolvedValueOnce(envelope({}))
    .mockResolvedValueOnce(offline());
  await expect(
    generate(task, new OpenAI(c, send, async () => {}), "live", 2),
  ).rejects.toMatchObject({ status: 503 });
  expect(send).toHaveBeenCalledTimes(3);
  const blocked = vi.fn(async () =>
    Response.json({ choices: [{ finish_reason: "content_filter" }] }),
  );
  await expect(
    generate(task, new OpenAI(c, blocked), "live", 2),
  ).rejects.toMatchObject({ status: 502 });
  expect(blocked).toHaveBeenCalledTimes(1);
});
