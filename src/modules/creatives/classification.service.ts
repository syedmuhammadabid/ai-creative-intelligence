import { z } from "zod";
import type { Policy } from "../../config/env.js";
export const category = z.enum([
  "winning",
  "scaling_opportunity",
  "underperforming",
  "average",
  "insufficient_data",
]);
export function classify(
  r: {
    spend: number;
    impressions: number;
    cpa: number | null;
    roas: number | null;
  },
  t: Policy,
) {
  const result = (
    classification: z.infer<typeof category>,
    ...reasons: string[]
  ) => ({
    classification,
    reasons,
    sufficientData: classification !== "insufficient_data",
    thresholds: t,
  });
  const gaps = [];
  if (r.impressions < t.minImpressions) gaps.push("Below minimum impressions");
  if (r.spend < t.minEvaluationSpend)
    gaps.push("Below minimum evaluation spend");
  if (gaps.length) return result("insufficient_data", ...gaps);
  const returns = r.roas !== null && r.roas >= t.targetRoas;
  const cost = r.cpa !== null && r.cpa <= t.targetCpa;
  if (returns && cost)
    return r.spend <= t.scalingSpendCeiling
      ? result(
          "scaling_opportunity",
          "Both targets met at or below the scaling ceiling",
        )
      : result("winning", "Both targets met above the scaling ceiling");
  const reasons = [
    returns ? "ROAS meets target" : "ROAS below target",
    r.cpa === null
      ? "No purchases"
      : cost
        ? "CPA meets target"
        : "CPA above target",
  ];
  return result(!returns && !cost ? "underperforming" : "average", ...reasons);
}
