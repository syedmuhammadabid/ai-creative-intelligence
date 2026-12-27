import { test, expect } from "vitest";
import { classify } from "../src/modules/creatives/classification.service.js";
import { policy, config } from "../src/config/env.js";
const t = policy(config.parse({}));
test("precedence and inclusive boundaries", () => {
  const base = { impressions: 1000, spend: 250, roas: 3, cpa: 30 };
  const label = (patch: Partial<Parameters<typeof classify>[0]>) =>
    classify({ ...base, ...patch }, t).classification;
  expect(label({})).toBe("scaling_opportunity");
  expect(label({ spend: 100 })).toBe("scaling_opportunity");
  expect(label({ spend: 250.01 })).toBe("winning");
  for (const patch of [
    { spend: 0, roas: null },
    { spend: 99 },
    { impressions: 999 },
  ])
    expect(label(patch)).toBe("insufficient_data");
  expect(label({ roas: 2, cpa: null })).toBe("underperforming");
  expect(label({ roas: 2 })).toBe("average");
  expect(label({ cpa: 31 })).toBe("average");
  expect(classify(base, { ...t, targetRoas: 4 }).classification).toBe(
    "average",
  );
});
