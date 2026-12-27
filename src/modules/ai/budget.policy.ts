import type { Report } from "../creatives/creative.service.js";
import { invalid } from "./ai.provider.js";
import { analysis as output } from "./schemas.js";
import { z } from "zod";

type Row = Report["creatives"][number];
type Action = z.infer<typeof output>["budgetRecommendations"][number]["action"];

// Each option pairs a spend decision with a controlled experiment.
// Only these verified pairs may appear as actionable recommendations.
const strategies = {
  protect: {
    id: "protect",
    action: "gradual_test",
    recommendation:
      "Protect the baseline and test a small increase against an unchanged audience.",
  },
  scale: {
    id: "scale",
    action: "gradual_test",
    recommendation:
      "Test a gradual increase while watching acquisition costs for deterioration.",
  },
  hold: {
    id: "hold",
    action: "hold",
    recommendation:
      "Keep spend steady and compare a fresh hook with the current creative.",
  },
  offer: {
    id: "offer",
    action: "retest",
    recommendation:
      "Isolate the offer in a controlled comparison before reallocating spend.",
  },
  demo: {
    id: "demo",
    action: "retest",
    recommendation:
      "Compare a product demonstration with the existing opening at unchanged spend.",
  },
  reduce: {
    id: "reduce",
    action: "reduce",
    recommendation: "Reduce exposure and retest with a product-led opening.",
  },
  wait: {
    id: "wait",
    action: "hold",
    recommendation:
      "Collect more impressions and spend history before judging efficiency.",
  },
} as const satisfies Record<
  string,
  { id: string; action: Action; recommendation: string }
>;
const options = {
  winning: [strategies.protect, strategies.scale, strategies.hold],
  scaling_opportunity: [strategies.scale, strategies.hold, strategies.protect],
  average: [strategies.offer, strategies.demo, strategies.hold],
  underperforming: [strategies.reduce, strategies.demo, strategies.offer],
  insufficient_data: [strategies.wait],
};
export function guidance(row: Row) {
  return {
    observation: row.reasons.join(". "),
    options: options[row.classification],
  };
}

// The wire contract cannot carry financial values or override classifications.
export const plan = z.strictObject({
  summary: output.shape.summary,
  risks: output.shape.risks,
  decisions: z
    .array(
      z.strictObject({
        creativeId: z.string(),
        optionId: z.enum(Object.keys(strategies)),
        experiment: output.shape.insights.element.shape.experiment,
        priority: output.shape.insights.element.shape.priority,
        confidence: output.shape.budgetRecommendations.element.shape.confidence,
      }),
    )
    .min(1),
});
export type Plan = z.infer<typeof plan>;
export function expandPlan(
  rows: Row[],
  proposal: Plan,
): z.infer<typeof output> {
  const insights: z.infer<typeof output>["insights"] = [];
  const budgetRecommendations: z.infer<typeof output>["budgetRecommendations"] =
    [];
  for (const {
    creativeId,
    optionId,
    experiment,
    priority,
    confidence,
  } of proposal.decisions) {
    const row = rows.find((r) => r.creativeId === creativeId) ?? invalid();
    const { observation, options } = guidance(row);
    const choice = options.find((o) => o.id === optionId) ?? invalid();
    const common = {
      creativeId,
      priority,
      evidence: { roas: row.roas, cpa: row.cpa },
    };
    insights.push({
      ...common,
      classification: row.classification,
      observation,
      experiment,
      recommendation: choice.recommendation,
    });
    budgetRecommendations.push({
      ...common,
      confidence,
      action: choice.action,
      currentSpend: row.spend,
      rationale: observation,
    });
  }
  return {
    summary: proposal.summary,
    risks: proposal.risks,
    insights,
    budgetRecommendations,
  };
}
