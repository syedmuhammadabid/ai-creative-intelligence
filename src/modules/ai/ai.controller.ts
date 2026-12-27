import type { Response } from "express";
import type { Config } from "../../config/env.js";
import { log } from "../../utils/logger.js";
import type { Creative } from "../creatives/metrics.service.js";
import type { Job, Provider } from "./ai.provider.js";
import { runJob } from "./ai.service.js";
import type { AnalysisInput, Brief } from "./schemas.js";

export function aiController(
  rows: Creative[],
  config: Config,
  provider: Provider,
) {
  async function respond(job: Job, res: Response) {
    log.info(
      {
        requestId: res.locals.requestId,
        kind: job.kind,
        provider: config.AI_PROVIDER,
      },
      "generating",
    );
    const data = await runJob(job, rows, config, provider);
    log.info(
      { requestId: res.locals.requestId, kind: job.kind, ...data.metadata },
      "generation validated",
    );
    res.json({ success: true, data });
  }
  return {
    analyze: (input: AnalysisInput, res: Response) =>
      respond({ kind: "analysis", input }, res),
    generateConcepts: (input: Brief, res: Response) =>
      respond({ kind: "concepts", input }, res),
  };
}
