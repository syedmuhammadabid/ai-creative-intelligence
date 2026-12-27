import { z } from "zod";
const positive = z.coerce.number().positive().max(1e6);
export const config = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535).default(32871),
    AI_MODE: z.enum(["mock", "live"]).default("mock"),
    AI_PROVIDER: z.enum(["mock", "openai"]).default("mock"),
    OPENAI_MODEL: z.string().trim().optional(),
    OPENAI_API_KEY: z.string().trim().optional(),
    TIMEOUT_MS: positive.int().max(120000).default(45000),
    AI_LIMIT: positive.int().default(20),
    MAX_CONCEPTS: positive.int().max(20).default(10),
    CORS_ORIGIN: z.url({ protocol: /^https?$/ }).optional(),
    PRECISION: z.coerce.number().int().min(0).max(8).default(2),
    CLASSIFICATION_STRATEGY: z.literal("conservative").default("conservative"),
    TARGET_ROAS: positive.default(3),
    TARGET_CPA: positive.default(30),
    MIN_IMPRESSIONS: positive.int().default(1000),
    MIN_EVALUATION_SPEND: positive.default(100),
    SCALING_SPEND_CEILING: positive.default(250),
  })
  .refine(
    (c) =>
      c.AI_MODE === "mock"
        ? c.AI_PROVIDER === "mock"
        : c.AI_PROVIDER === "openai" && !!c.OPENAI_MODEL && !!c.OPENAI_API_KEY,
    "Check AI mode, provider and live credentials",
  );
export type Config = z.infer<typeof config>;
export function policy(c: Config) {
  return {
    targetRoas: c.TARGET_ROAS,
    targetCpa: c.TARGET_CPA,
    minImpressions: c.MIN_IMPRESSIONS,
    minEvaluationSpend: c.MIN_EVALUATION_SPEND,
    scalingSpendCeiling: c.SCALING_SPEND_CEILING,
  };
}
export type Policy = ReturnType<typeof policy>;
