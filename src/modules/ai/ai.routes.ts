import { Router, json } from "express";
import { rateLimit } from "express-rate-limit";
import type { Config } from "../../config/env.js";
import { validate } from "../../middleware/validation.middleware.js";
import { Failure } from "../../utils/failure.js";
import type { Creative } from "../creatives/metrics.service.js";
import { aiController } from "./ai.controller.js";
import type { Provider } from "./ai.provider.js";
import { analysisInput, conceptInput } from "./schemas.js";

export function aiRoutes(rows: Creative[], config: Config, provider: Provider) {
  const router = Router();
  const controller = aiController(rows, config, provider);
  router.use(
    rateLimit({
      windowMs: 60000,
      limit: config.AI_LIMIT,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (_req, _res, next) => next(new Failure(429, "RATE_LIMIT")),
    }),
    json({ limit: "16kb", inflate: false }),
  );
  router.post("/analyze", validate("body", analysisInput, controller.analyze));
  router.post(
    "/generate-concepts",
    validate(
      "body",
      conceptInput(config.MAX_CONCEPTS),
      controller.generateConcepts,
    ),
  );
  return router;
}
