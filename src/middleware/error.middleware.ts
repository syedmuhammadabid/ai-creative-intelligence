import type { ErrorRequestHandler } from "express";
import { z } from "zod";
import { Failure } from "../utils/failure.js";
import { log } from "../utils/logger.js";
export const errorMiddleware: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const validation = err instanceof z.ZodError;
  const { status, code } =
    err instanceof Failure
      ? err
      : validation
        ? new Failure(422, "VALIDATION_ERROR")
        : err.status === 413
          ? new Failure(413, "BODY_TOO_LARGE")
          : err.status === 415
            ? new Failure(415, "UNSUPPORTED_ENCODING")
            : err.status === 400
              ? new Failure(400, "MALFORMED_REQUEST")
              : new Failure(500, "INTERNAL_ERROR");
  const requestId = res.locals.requestId;
  const details = validation
    ? err.issues.map((i: z.core.$ZodIssue) => ({
        field: i.path.join("."),
        issue: i.code,
      }))
    : [];
  log.warn({ requestId, status, code, details }, "request failed");
  res.status(status).json({
    success: false,
    error: {
      code,
      message: code.replaceAll("_", " ").toLowerCase(),
      details,
    },
    requestId,
  });
};
