import type { RequestHandler, Response } from "express";
import type { ZodType } from "zod";

export function validate<T>(
  source: "query" | "body",
  schema: ZodType<T>,
  controller: (input: T, res: Response) => void | Promise<void>,
): RequestHandler {
  return (req, res) => controller(schema.parse(req[source]), res);
}
