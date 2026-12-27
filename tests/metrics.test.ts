import { test, expect } from "vitest";
import data from "../src/data/creatives.json" with { type: "json" };
import {
  dataset,
  metrics,
  display,
} from "../src/modules/creatives/metrics.service.js";
import { policy, config } from "../src/config/env.js";
import { performance } from "../src/modules/creatives/creative.service.js";
const rows = dataset.parse(data),
  t = policy(config.parse({}));
test.each(["asc", "desc"] as const)(
  "CPA sorting preserves ties and puts missing costs last (%s)",
  (order) => {
    const source = [
      rows[7],
      rows[0],
      { ...rows[0], creativeId: "CR-011" },
      rows[1],
    ];
    const sorted = performance(source, { sortBy: "cpa", order }, t);
    expect(sorted.creatives.map((r) => r.creativeId)).toEqual(
      order === "asc"
        ? ["CR-001", "CR-011", "CR-002", "CR-008"]
        : ["CR-002", "CR-001", "CR-011", "CR-008"],
    );
    expect(source[0].creativeId).toBe("CR-008");
  },
);
test("metrics and precision", () => {
  const m = metrics(rows[0]);
  expect(display(m, 2)).toEqual({
    ctr: 3.4,
    cpc: 0.35,
    cpm: 12,
    cpa: 15,
    roas: 5.6,
    conversionRate: 2.35,
  });
  expect(display(m, 4).cpc).toBe(0.3529);
  expect(m.cpc).toBeCloseTo(1500 / 4250, 10);
  expect(
    Object.values(
      metrics({
        impressions: 0,
        clicks: 0,
        purchases: 0,
        revenue: 0,
        spend: 0,
      }),
    ),
  ).toEqual(Array(6).fill(null));
});
test("strict ingestion", () => {
  for (const patch of [
    { spend: -1 },
    { clicks: NaN },
    { revenue: Infinity },
    { impressions: 1 },
    { purchases: 5000 },
    { clicks: 1.2 },
    { purchases: -1 },
    { currency: "GBP" },
    { creativeType: "text" },
    { platform: "x" },
    { creativeId: "" },
    { spend: "4" },
  ])
    expect(dataset.safeParse([{ ...rows[0], ...patch }]).success).toBe(false);
  expect(() => dataset.parse([...rows, rows[0]])).toThrow(/Duplicate/);
  expect(() => metrics({ ...rows[0], spend: -1 })).toThrow();
});
test("weighted totals and empty selection", () => {
  const r = performance(rows, {}, t);
  expect(r.summary.spend).toBe(rows.reduce((s, x) => s + x.spend, 0));
  expect(r.summary.roas).toBeCloseTo(r.summary.revenue / r.summary.spend, 10);
  expect(r.summary.cpa).toBeCloseTo(r.summary.spend / r.summary.purchases, 10);
  expect(r.platformSummary.meta.spend).toBe(4315);
  expect(
    performance(rows.slice(0, 1), { platform: "google" }, t).summary.roas,
  ).toBeNull();
  expect(r.creatives[7].classification).toBe("insufficient_data");
});
