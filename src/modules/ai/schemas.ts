import { promisesOutcome } from "./claims.js";
import { z } from "zod";
import { format, platform } from "../creatives/metrics.service.js";
import { category } from "../creatives/classification.service.js";
// Apply the same checks before sending a brief and before returning generated text.
function safeText(value: string) {
  const normalized = value.normalize("NFKC");
  return !/[\p{Cc}\p{Cf}<>]|\bCR[\s\p{Pd}_]*\p{N}|sk-[\w-]{15,}|bearer\s+\S+|openai_api_key|(?:password|passwd|secret|api[_ -]?key|access[_ -]?token|authorization)\s*["']?\s*[:=]|-----BEGIN [\w ]*PRIVATE KEY/iu.test(
    normalized,
  );
}
const input = z.string().trim().min(2).max(300).refine(safeText);
const target = z.number().positive().max(1e6);
export const analysisInput = z.strictObject({
  platform: platform.optional(),
  objective: input,
  targetRoas: target.optional(),
  targetCpa: target.optional(),
});
export const conceptInput = (max: number) =>
  z.strictObject({
    product: input,
    targetAudience: input,
    brandTone: input,
    platform,
    objective: input,
    conceptCount: z.int().min(1).max(max),
  });
const prose = z
  .string()
  .trim()
  .min(1)
  .max(1800)
  .refine(safeText)
  .refine((s) => !promisesOutcome(s));
const qualitative = prose.refine(
  (s) =>
    !/[\p{N}$%€£]|\b(?:double|triple|twice|half|thousand|hundred|unlimited|percent|dollars|profitable)\b/iu.test(
      s,
    ),
);
const interpretation = qualitative.refine(
  (s) =>
    !/\b(?:raise|boost|increase|cut|reduce|expand|scale|multiply|triple)\s+(?:the\s+|your\s+|our\s+)?(?:ad\s+)?(?:budgets?|spend(?:ing)?|funds?)\b|\bscale (?:immediately|aggressively)\b/i.test(
      s,
    ),
);
export const experiment = interpretation
  .min(20)
  .max(500)
  .refine(
    (s) => !/(?:budget|spend|funding|investment|allocation|scale up)/i.test(s),
  );
const evidence = z.strictObject({
  roas: z.number().nullable(),
  cpa: z.number().nullable(),
});
const shared = {
  creativeId: z.string(),
  priority: z.enum(["high", "medium", "low"]),
  evidence,
};
export const analysis = z.strictObject({
  summary: interpretation,
  insights: z
    .array(
      z.strictObject({
        ...shared,
        classification: category,
        observation: qualitative,
        experiment: experiment,
        recommendation: qualitative,
      }),
    )
    .min(1),
  budgetRecommendations: z
    .array(
      z.strictObject({
        ...shared,
        currentSpend: z.number(),
        action: z.enum(["gradual_test", "hold", "reduce", "retest"]),
        rationale: qualitative,
        confidence: z.enum(["low", "medium", "high"]),
      }),
    )
    .min(1),
  risks: z.array(interpretation).min(1),
});
export function safeCopy(s: string) {
  return (
    !promisesOutcome(s) &&
    !/\b(?:roas|cpa|ctr|cpm|cpc|conversion rate|return on ad spend|cost per acquisition|click.through rate|guaranteed (?:results|profit)|proven (?:sales|performance|return))\b|\p{N}\s*(?:%|[×x]\b|(?:sales|orders|purchases|clicks|impressions|conversions)\b)|[$€£]\s*\p{N}/iu.test(
      s.normalize("NFKC"),
    )
  );
}
const copy = prose.refine(safeCopy);
export const concepts = z.strictObject({
  concepts: z
    .array(
      z.strictObject({
        title: copy,
        format,
        marketingAngle: copy,
        openingHook: copy,
        headline: copy,
        primaryCopy: copy,
        callToAction: copy,
        visualDirection: copy,
        imageGenerationPrompt: copy,
        supportingCreativeIds: z.array(z.string()).min(1),
        rationale: copy,
      }),
    )
    .min(1),
});
export type Brief = z.infer<ReturnType<typeof conceptInput>>;
export type AnalysisInput = z.infer<typeof analysisInput>;
