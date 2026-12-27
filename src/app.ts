import { fileURLToPath } from "node:url";
import { performance as timer } from "node:perf_hooks";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import swagger from "swagger-ui-express";
import data from "./data/creatives.json" with { type: "json" };
import { dataset } from "./modules/creatives/metrics.service.js";
import { type Config } from "./config/env.js";
import { Mock } from "./modules/ai/mock.provider.js";
import { OpenAI } from "./modules/ai/openai.provider.js";
import { type Provider } from "./modules/ai/ai.provider.js";
import { docs } from "./docs.js";
import { creativeRoutes } from "./modules/creatives/creative.routes.js";
import { aiRoutes } from "./modules/ai/ai.routes.js";
import { log } from "./utils/logger.js";
import { Failure } from "./utils/failure.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
export function createApp(
  c: Config,
  provider: Provider = c.AI_MODE === "mock" ? new Mock() : new OpenAI(c),
  source: unknown = data,
) {
  const rows = dataset.parse(source);
  const app = express();

  app.use((req, res, next) => {
    const requestId = randomUUID(),
      start = timer.now();
    res.locals.requestId = requestId;
    res.set("X-Request-ID", requestId);
    res.set("Cache-Control", "no-store");
    log.info({ requestId, method: req.method }, "incoming");
    res.on("finish", () =>
      log.info(
        { requestId, status: res.statusCode, durationMs: timer.now() - start },
        "completed",
      ),
    );
    next();
  });
  app.use(
    helmet({
      strictTransportSecurity: false,
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
    }),
    cors({ origin: c.CORS_ORIGIN ?? false }),
  );
  const spec = docs(c.MAX_CONCEPTS);
  app.use(
    express.static(fileURLToPath(new URL("../public/", import.meta.url))),
  );
  app.get("/openapi.json", (_, res) => res.json(spec));
  app.use("/docs", swagger.serve, swagger.setup(spec));
  app.get("/health", (_, res) =>
    res.json({
      status: "healthy",
      timestamp: new Date().toISOString(),
      services: {
        application: "healthy",
        dataset: "healthy",
        ai: c.AI_PROVIDER,
        availability: c.AI_MODE === "mock" ? "local" : "unchecked",
      },
    }),
  );
  app.use("/api/creatives", creativeRoutes(rows, c));
  app.use("/api/ai", aiRoutes(rows, c, provider));
  app.use((_req, _res, next) => next(new Failure(404, "NOT_FOUND")));
  app.use(errorMiddleware);
  return app;
}
