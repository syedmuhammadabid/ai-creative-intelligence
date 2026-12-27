import { z } from "zod";
import {
  aggregate,
  display,
  metrics,
  platform,
  type Creative,
} from "./metrics.service.js";
import { classify } from "./classification.service.js";
import type { Policy } from "../../config/env.js";
export const query = z
  .strictObject({
    platform: platform.optional(),
    sortBy: z.enum(["roas", "cpa"]).optional(),
    order: z.enum(["asc", "desc"]).optional(),
  })
  .refine((q) => !q.order || !!q.sortBy, "order requires sortBy");
export function performance(
  rows: Creative[],
  q: z.infer<typeof query>,
  thresholds: Policy,
) {
  const selected = rows.filter((r) => !q.platform || r.platform === q.platform);
  const creatives = selected.map((r) => {
    const row = { ...r, ...metrics(r) };
    return { ...row, ...classify(row, thresholds) };
  });
  const key = q.sortBy;
  if (key)
    creatives.sort((a, b) => {
      const x = a[key],
        y = b[key];
      if (x === y) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      return q.order === "asc" ? x - y : y - x;
    });
  const platformSummary = Object.fromEntries(
    [...new Set(selected.map((r) => r.platform))].map((p) => [
      p,
      aggregate(selected.filter((r) => r.platform === p)),
    ]),
  );
  return {
    summary: aggregate(selected),
    platformSummary,
    creatives,
    metadata: {
      totalCreatives: rows.length,
      filteredCreatives: selected.length,
      platform: q.platform ?? null,
      sortBy: key ?? null,
      order: key ? (q.order ?? "desc") : null,
    },
  };
}
export type Report = ReturnType<typeof performance>;
export function serialize(report: Report, digits: number) {
  return {
    ...report,
    summary: display(report.summary, digits),
    creatives: report.creatives.map((r) => display(r, digits)),
    platformSummary: Object.fromEntries(
      Object.entries(report.platformSummary).map(([p, r]) => [
        p,
        display(r, digits),
      ]),
    ),
  };
}
