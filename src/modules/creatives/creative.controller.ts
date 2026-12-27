import type { Response } from "express";
import { policy, type Config } from "../../config/env.js";
import { performance, serialize } from "./creative.service.js";
import type { Creative } from "./metrics.service.js";

export function getPerformance(rows: Creative[], config: Config) {
  const thresholds = policy(config);
  return (input: Parameters<typeof performance>[1], res: Response) => {
    const report = performance(rows, input, thresholds);
    res.json({ success: true, data: serialize(report, config.PRECISION) });
  };
}
