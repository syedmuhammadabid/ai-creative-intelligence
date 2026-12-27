import { Failure } from "../../utils/failure.js";
import { z } from "zod";
import type { Report } from "../creatives/creative.service.js";
import type { AnalysisInput, Brief } from "./schemas.js";
export type Job =
  | { kind: "analysis"; input: AnalysisInput }
  | { kind: "concepts"; input: Brief };
export type Task = Job & { report: Report };
export const usageSchema = z.object({
  prompt_tokens: z.int().nonnegative(),
  completion_tokens: z.int().nonnegative(),
  total_tokens: z.int().nonnegative(),
});
export type ProviderStats = {
  attempts: number;
  model: string | null;
  usage: z.infer<typeof usageSchema> | null;
};
export type Observer = (stats: ProviderStats) => void;
export interface Provider {
  generate(task: Task, schema: z.ZodType, observe?: Observer): Promise<unknown>;
}
export function invalid(): never {
  throw new Failure(502, "INVALID_AI_OUTPUT");
}
