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
  generate(
    task: Task,
    schema: z.ZodType,
    observe?: Observer,
    recovery?: Recovery,
  ): Promise<unknown>;
}
export type Recovery = { used: number; reason: string };
export class InvalidOutput extends Failure {
  constructor(readonly reason: string) {
    super(502, "INVALID_AI_OUTPUT");
  }
}
export function invalid(reason = "decision_policy"): never {
  throw new InvalidOutput(reason);
}
export function schemaFailure(error: z.ZodError): never {
  // Only schema-defined path components, never provider values or issue messages.
  const issue = error.issues[0];
  return invalid(
    issue.path.filter((k) => typeof k === "string").join(".") || "schema",
  );
}
