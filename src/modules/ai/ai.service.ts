import { log } from "../../utils/logger.js";
import { contradicts } from "./claims.js";
import { guidance } from "./budget.policy.js";
import { Failure } from "../../utils/failure.js";
import { prompts } from "./prompt.builder.js";
import { analysis, concepts } from "./schemas.js";
import {
  type ProviderStats,
  InvalidOutput,
  schemaFailure,
  type Recovery,
  invalid,
  type Task,
  type Provider,
} from "./ai.provider.js";
import { display, type Creative } from "../creatives/metrics.service.js";
import { performance } from "../creatives/creative.service.js";
import { policy, type Config } from "../../config/env.js";
import type { Job } from "./ai.provider.js";

export function runJob(
  job: Job,
  rows: Creative[],
  config: Config,
  provider: Provider,
) {
  const targets = policy(config);
  if (job.kind === "analysis") {
    targets.targetCpa = job.input.targetCpa ?? targets.targetCpa;
    targets.targetRoas = job.input.targetRoas ?? targets.targetRoas;
  }
  const report = performance(rows, { platform: job.input.platform }, targets);
  return generate(
    { ...job, report },
    provider,
    config.AI_MODE,
    config.PRECISION,
  );
}
export const label = "AI-generated suggestion — performance not yet validated.";
export async function generate(
  task: Task,
  provider: Provider,
  mode: "mock" | "live",
  digits: number,
) {
  const rows = task.report.creatives;
  if (!rows.length) throw new Failure(404, "NO_CREATIVES");
  const started = globalThis.performance.now();
  const metadata = {
    mode,
    promptVersion: prompts[task.kind].version,
    latencyMs: 0,
    attempts: 1,
    model: null,
    usage: null,
  } as ProviderStats & {
    mode: typeof mode;
    promptVersion: string;
    latencyMs: number;
  };
  const validate = async (recovery?: Recovery) => {
    const call = async (schema: typeof analysis | typeof concepts) => {
      const value = await provider.generate(
        structuredClone(task),
        schema,
        ({ model, usage, attempts }) => {
          metadata.model = model;
          metadata.usage = usage;
          metadata.attempts = attempts;
        },
        recovery,
      );
      metadata.latencyMs = Math.round(globalThis.performance.now() - started);
      return value;
    };
    const lookup = (id: string) =>
      rows.find((r) => r.creativeId === id) ?? invalid("creativeId");
    if (task.kind === "concepts") {
      const result = concepts.safeParse(await call(concepts));
      if (!result.success) return schemaFailure(result.error);
      const items = result.data.concepts;
      if (
        items.length !== task.input.conceptCount ||
        new Set(items.map((i) => i.title.toLowerCase())).size !==
          items.length ||
        new Set(items.map((i) => i.openingHook.toLowerCase())).size !==
          items.length
      )
        return invalid("concept_count_or_duplicates");
      for (const item of items) {
        if (
          new Set(item.supportingCreativeIds).size !==
          item.supportingCreativeIds.length
        )
          return invalid("supportingCreativeIds");
        item.supportingCreativeIds.forEach(lookup);
      }
      return { metadata, concepts: items.map((item) => ({ ...item, label })) };
    }
    const result = analysis.safeParse(await call(analysis));
    if (!result.success) return schemaFailure(result.error);
    const { insights, budgetRecommendations } = result.data;
    if (
      [result.data.summary, ...result.data.risks].some((text) =>
        contradicts(text, rows),
      )
    )
      return invalid("contradiction");
    for (const group of [insights, budgetRecommendations]) {
      if (
        group.length !== rows.length ||
        new Set(group.map((i) => i.creativeId)).size !== rows.length
      )
        return invalid();
      for (const item of group) {
        const row = lookup(item.creativeId);
        if (row.roas !== item.evidence.roas || row.cpa !== item.evidence.cpa)
          return invalid();
        const { observation, options } = guidance(row);
        if ("classification" in item) {
          if (
            row.classification !== item.classification ||
            item.observation !== observation ||
            contradicts(item.experiment, [row])
          )
            return invalid();
        } else {
          const insight = insights.find(
            (i) => i.creativeId === item.creativeId,
          )!;
          if (
            item.currentSpend !== row.spend ||
            item.priority !== insight.priority ||
            item.rationale !== observation ||
            (row.classification === "insufficient_data" &&
              item.confidence !== "low") ||
            !options.some(
              (o) =>
                o.action === item.action &&
                o.recommendation === insight.recommendation,
            )
          )
            return invalid();
        }
        const { roas, cpa } = display(row, digits);
        item.evidence = { roas, cpa };
      }
    }
    return {
      ...result.data,
      metadata,
      thresholds: rows[0].thresholds,
      notice:
        "Budget changes are hypotheses. Monitor spend, CPA and ROAS. Revenue is not profit.",
    };
  };
  let recovery: Recovery | undefined;
  for (;;) {
    try {
      return await validate(recovery);
    } catch (error) {
      if (!(error instanceof InvalidOutput)) throw error;
      const retry =
        mode === "live" &&
        !recovery &&
        metadata.attempts < 3 &&
        error.reason !== "envelope";
      log.warn(
        {
          kind: task.kind,
          reason: error.reason,
          attempts: metadata.attempts,
          retry,
        },
        "AI validation rejected output",
      );
      if (!retry) throw error;
      recovery = { used: metadata.attempts, reason: error.reason };
    }
  }
}
