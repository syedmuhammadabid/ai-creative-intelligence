import { Failure } from "../../utils/failure.js";
import { z } from "zod";
import type { Report } from "../creatives/creative.service.js";
import type { AnalysisInput, Brief } from "./schemas.js";
export type Job =
  | { kind: "analysis"; input: AnalysisInput }
  | { kind: "concepts"; input: Brief };
export type Task = Job & { report: Report };
export interface Provider {
  generate(task: Task, schema: z.ZodType): Promise<unknown>;
}
export function invalid(): never {
  throw new Failure(502, "INVALID_AI_OUTPUT");
}
