import { readFileSync, existsSync } from "node:fs";
function sample(name: string) {
  const path = new URL("../samples/" + name + ".json", import.meta.url);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : undefined;
}
import { z } from "zod";
import {
  analysis,
  analysisInput,
  conceptInput,
  concepts,
} from "./modules/ai/schemas.js";
import { category } from "./modules/creatives/classification.service.js";
import { totals, raw, platform } from "./modules/creatives/metrics.service.js";
import { query } from "./modules/creatives/creative.service.js";
export const brief = {
  product: "Premium Performance Polo Shirt",
  targetAudience: "Men aged 25-45",
  platform: "meta",
  objective: "Increase online purchases",
  brandTone: "Premium and modern",
  conceptCount: 2,
};
export const goal = {
  platform: "meta",
  objective: "Improve ROAS and reduce acquisition costs",
  targetRoas: 3,
  targetCpa: 30,
};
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
const metadata = z.object({ mode: z.enum(["mock", "live"]), promptVersion: s });
const report = z.object({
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
    sortBy: s.nullable(),
    order: s.nullable(),
  }),
});
const failure = z.object({
  success: z.literal(false),
  requestId: s,
  error: z.object({
    code: s,
    message: s,
    details: z.array(z.object({ field: s, issue: s })),
  }),
});
function content(schema: z.ZodType, example?: unknown) {
  const json = z.toJSONSchema(schema, { target: "openapi-3.0" });
  return { "application/json": { schema: json, example } };
}
const success = (data: z.ZodType) =>
  z.object({ success: z.literal(true), data });
function responses(schema: z.ZodType, codes: number[], name: string) {
  return {
    200: { description: "Success", content: content(schema, sample(name)) },
    ...Object.fromEntries(
      codes.map((code) => [
        code,
        {
          description: (
            {
              400: "Malformed JSON",
              404: "No matching creatives",
              413: "Body too large",
              415: "Unsupported encoding",
              422: "Invalid input",
              429: "Rate limit",
              500: "Internal error",
              502: "Unverified output",
              503: "Provider unavailable",
              504: "Provider timeout",
            } as Record<number, string>
          )[code],
          content: content(
            failure,
            code === 422
              ? sample(name === "concepts" ? "invalid-count" : "error")
              : undefined,
          ),
        },
      ]),
    ),
  };
}
function post(
  summary: string,
  input: z.ZodType,
  example: unknown,
  output: z.ZodType,
) {
  return {
    post: {
      summary,
      requestBody: { required: true, content: content(input, example) },
      responses: responses(
        success(output),
        [400, 404, 413, 415, 422, 429, 500, 502, 503, 504],
        example === goal ? "analysis" : "concepts",
      ),
    },
  };
}
export function docs(max: number) {
  return {
    openapi: "3.0.3",
    info: {
      title: "Creative Intelligence",
      version: "1.0.0",
      description:
        "Local USD history. Offline by default (AI_MODE=mock, AI_PROVIDER=mock). For live output set AI_MODE=live, AI_PROVIDER=openai, OPENAI_MODEL and OPENAI_API_KEY. See README and samples/ for complete responses.",
    },
    paths: {
      "/health": {
        get: {
          summary: "Check application and dataset without calling AI",
          responses: responses(
            z.object({
              status: s,
              timestamp: s,
              services: z.object({
                application: s,
                dataset: s,
                ai: s,
                availability: s,
              }),
            }),
            [500],
            "health",
          ),
        },
      },
      "/api/creatives/performance": {
        get: {
          summary:
            "Weighted performance within selection. Order requires sortBy and defaults to desc.",
          parameters: Object.entries(query.shape).map(([name, v]) => ({
            in: "query",
            name,
            schema: z.toJSONSchema(v.unwrap(), { target: "openapi-3.0" }),
          })),
          responses: responses(success(report), [422, 500], "performance"),
        },
      },
      "/api/ai/analyze": post(
        "Interpret performance",
        analysisInput,
        goal,
        analysis.extend({ metadata, thresholds, notice: s }),
      ),
      "/api/ai/generate-concepts": post(
        "Propose untested creative ideas",
        conceptInput(max),
        { ...brief, conceptCount: Math.min(max, 2) },
        concepts.extend({
          metadata,
          concepts: z.array(
            concepts.shape.concepts.element.extend({ label: s }),
          ),
        }),
      ),
    },
  };
}
