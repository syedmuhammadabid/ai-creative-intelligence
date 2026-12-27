import { z } from "zod";
import { usageSchema } from "./modules/ai/ai.provider.js";
import { analysis, concepts } from "./modules/ai/schemas.js";
import { category } from "./modules/creatives/classification.service.js";
import { totals, raw, platform } from "./modules/creatives/metrics.service.js";
const n = z.number(),
  s = z.string(),
  ratio = n.nullable();
const measures = {
  ctr: ratio,
  cpa: ratio,
  cpc: ratio,
  cpm: ratio,
  conversionRate: ratio,
  roas: ratio,
};
const summary = totals.extend({ ...measures, currency: z.literal("USD") });
const thresholds = z.object({
  targetRoas: n,
  targetCpa: n,
  minImpressions: n,
  minEvaluationSpend: n,
  scalingSpendCeiling: n,
});
const metadata = z.object({
  mode: z.enum(["mock", "live"]),
  promptVersion: s,
  latencyMs: z.int().nonnegative(),
  attempts: z.int().positive(),
  model: s.nullable(),
  usage: usageSchema.nullable(),
});
export const report = z.object({
  summary,
  platformSummary: z.partialRecord(platform, summary),
  creatives: z.array(
    z.object({
      ...raw.shape,
      ...measures,
      classification: category,
      reasons: z.array(s),
      thresholds,
      sufficientData: z.boolean(),
    }),
  ),
  metadata: z.object({
    totalCreatives: n,
    filteredCreatives: n,
    platform: platform.nullable(),
    sortBy: z.enum(["roas", "cpa"]).nullable(),
    order: z.enum(["asc", "desc"]).nullable(),
  }),
});
export const failure = z.object({
  success: z.literal(false),
  requestId: s,
  error: z.object({
    code: s,
    message: s,
    details: z.array(z.object({ field: s, issue: s })),
  }),
});

export const health = z.object({
  status: z.literal("healthy"),
  timestamp: s,
  services: z.object({
    application: s,
    dataset: s,
    ai: z.enum(["mock", "openai"]),
    availability: z.enum(["local", "unchecked"]),
  }),
});
export const analysisResult = analysis.extend({
  metadata,
  thresholds,
  notice: s,
});
export const conceptResult = concepts.extend({
  metadata,
  concepts: z
    .array(concepts.shape.concepts.element.extend({ label: s }))
    .min(1),
});
export const success = (data: z.ZodType) =>
  z.object({ success: z.literal(true), data });
