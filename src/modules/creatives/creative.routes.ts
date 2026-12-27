import { Router } from "express";
import type { Config } from "../../config/env.js";
import { validate } from "../../middleware/validation.middleware.js";
import { getPerformance } from "./creative.controller.js";
import { query } from "./creative.service.js";
import type { Creative } from "./metrics.service.js";

export function creativeRoutes(rows: Creative[], config: Config) {
  const router = Router();
  router.get(
    "/performance",
    validate("query", query, getPerformance(rows, config)),
  );
  return router;
}
