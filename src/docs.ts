import {
  report,
  failure,
  health,
  analysisResult,
  conceptResult,
  success,
} from "./contracts.js";
import { readFileSync, existsSync } from "node:fs";
function sample(name: string) {
  const path = new URL("../samples/" + name + ".json", import.meta.url);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : undefined;
}
import { z } from "zod";
import { analysisInput, conceptInput } from "./modules/ai/schemas.js";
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
function content(schema: z.ZodType, example?: unknown) {
  const json = z.toJSONSchema(schema, { target: "openapi-3.0" });
  return { "application/json": { schema: json, example } };
}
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
          responses: responses(health, [500], "health"),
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
        analysisResult,
      ),
      "/api/ai/generate-concepts": post(
        "Propose untested creative ideas",
        conceptInput(max),
        { ...brief, conceptCount: Math.min(max, 2) },
        conceptResult,
      ),
    },
  };
}
