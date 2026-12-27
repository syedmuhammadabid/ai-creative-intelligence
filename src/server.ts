import { log } from "./utils/logger.js";
import { createApp } from "./app.js";
import { config } from "./config/env.js";
import { z } from "zod";
import { existsSync } from "node:fs";
try {
  if (existsSync(".env")) process.loadEnvFile();
  const c = config.parse(process.env);
  createApp(c)
    .listen(c.PORT, "127.0.0.1")
    .once("listening", () =>
      log.info({ port: c.PORT, provider: c.AI_PROVIDER }, "listening"),
    )
    .on("error", (error: NodeJS.ErrnoException) => {
      log.error(
        { port: c.PORT, code: error.code },
        error.code === "EADDRINUSE"
          ? `Port ${c.PORT} is in use. Check http://127.0.0.1:${c.PORT}/ or set PORT to another free port.`
          : `Cannot listen on 127.0.0.1:${c.PORT}`,
      );
      process.exitCode = 1;
    });
} catch (err) {
  log.error(
    {
      issues:
        err instanceof z.ZodError
          ? err.issues.map((i) => ({
              path: i.path,
              reason: i.path.length ? i.code : i.message,
            }))
          : undefined,
    },
    "Check environment and creatives.json",
  );
  process.exitCode = 1;
}
