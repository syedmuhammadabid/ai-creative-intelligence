import { plan, expandPlan } from "./budget.policy.js";
import { Failure } from "../../utils/failure.js";
import { messages } from "./prompt.builder.js";
import { z } from "zod";
import { setTimeout as delay } from "node:timers/promises";
import type { Config } from "../../config/env.js";
import {
  type Observer,
  type Recovery,
  schemaFailure,
  usageSchema,
  invalid,
  type Provider,
  type Task,
} from "./ai.provider.js";

function retryDelay(headers: Headers) {
  const value = headers.get("retry-after");
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return seconds * 1000;
  const deadline = Date.parse(value);
  return Number.isFinite(deadline) ? deadline - Date.now() : 0;
}
export class OpenAI implements Provider {
  constructor(
    private config: Config,
    private send: typeof fetch = fetch,
    private wait: (ms: number) => Promise<void> = delay,
  ) {}
  async generate(
    task: Task,
    schema: z.ZodType,
    observe?: Observer,
    recovery?: Recovery,
  ) {
    const shape = z.toJSONSchema(task.kind === "analysis" ? plan : schema);
    delete shape.$schema;
    const prompt = messages(task);
    if (recovery)
      prompt[0].content +=
        " Generate a fresh answer. The previous response failed validation at " +
        recovery.reason +
        ". Check all constraints before returning.";
    const body = JSON.stringify({
      model: this.config.OPENAI_MODEL,
      store: false,
      messages: prompt,
      response_format: {
        type: "json_schema",
        json_schema: { name: task.kind, strict: true, schema: shape },
      },
    });
    const maxRetries = 2;
    for (let attempt = recovery?.used ?? 0; ; attempt++) {
      observe?.({ attempts: attempt + 1, model: null, usage: null });
      const signal = AbortSignal.timeout(this.config.TIMEOUT_MS);
      let backoff = 300 * 2 ** attempt;
      let timedOut = false;
      try {
        const res = await this.send(
          "https://api.openai.com/v1/chat/completions",
          {
            method: "POST",
            redirect: "error",
            signal,
            headers: {
              Authorization: "Bearer " + this.config.OPENAI_API_KEY,
              "Content-Type": "application/json",
            },
            body,
          },
        );
        if (res.ok) {
          const envelope = await res.json();
          const model = z
            .string()
            .regex(/^(?:gpt-|o[0-9]|chatgpt-)[a-z0-9._-]{1,90}$/i)
            .safeParse(envelope?.model);
          const usage = usageSchema.safeParse(envelope?.usage);
          observe?.({
            attempts: attempt + 1,
            model: model.data ?? null,
            usage: usage.data ?? null,
          });
          if (
            envelope?.choices?.[0]?.finish_reason !== "stop" ||
            envelope.choices[0].message?.refusal
          )
            return invalid("envelope");
          const content = envelope.choices[0].message?.content;
          if (typeof content !== "string") return invalid("envelope");
          const parsed: unknown = JSON.parse(content);
          if (task.kind === "concepts") return parsed;
          const result = plan.safeParse(parsed);
          if (!result.success) return schemaFailure(result.error);
          return expandPlan(task.report.creatives, result.data);
        }
        await res.body?.cancel();
        const retry =
          res.status === 429 || res.status === 408 || res.status >= 500;
        const after = retryDelay(res.headers);
        if (!retry || after > 5000) throw new Failure(503, "AI_UNAVAILABLE");
        if (after > backoff) backoff = after;
      } catch (error) {
        if (error instanceof Failure) throw error;
        if (error instanceof SyntaxError) return invalid("envelope");
        timedOut =
          signal.aborted ||
          (error instanceof Error && error.name === "TimeoutError");
      }
      if (attempt >= maxRetries)
        throw timedOut
          ? new Failure(504, "AI_TIMEOUT")
          : new Failure(503, "AI_UNAVAILABLE");
      await this.wait(backoff);
    }
  }
}
