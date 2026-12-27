import { ratio, round } from "../../utils/calculations.js";
import { z } from "zod";
import { Decimal } from "decimal.js";
export const platform = z.enum(["meta", "google", "tiktok"]);
export const format = z.enum(["video", "image", "carousel"]);
const count = z.int().nonnegative();
const money = z.number().nonnegative().max(1e12).multipleOf(0.01);
export const totals = z.object({
  impressions: count,
  clicks: count,
  spend: money,
  purchases: count,
  revenue: money,
});
const valid = (r: z.infer<typeof totals>) =>
  r.clicks <= r.impressions && r.purchases <= r.clicks;
export const raw = z
  .strictObject({
    ...totals.shape,
    creativeId: z.string().regex(/^CR-\d+$/),
    creativeName: z.string().trim().min(1).max(150),
    platform,
    creativeType: format,
    currency: z.literal("USD"),
  })
  .refine(valid, "Expected purchases <= clicks <= impressions");
export type Creative = z.infer<typeof raw>;
export const dataset = z
  .array(raw)
  .min(1)
  .refine(
    (rows) => new Set(rows.map((r) => r.creativeId)).size === rows.length,
    "Duplicate creative IDs",
  )
  .refine(
    (rows) => totals.safeParse(sumRows(rows)).success,
    "Combined totals exceed supported monetary or safe integer limits",
  );
export function metrics(input: z.infer<typeof totals>) {
  const {
    impressions: i,
    clicks: c,
    purchases: p,
    spend: s,
    revenue: r,
  } = totals.refine(valid).parse(input);
  return {
    ctr: ratio(c, i, 100),
    cpc: ratio(s, c),
    cpm: ratio(s, i, 1000),
    cpa: ratio(s, p),
    roas: ratio(r, s),
    conversionRate: ratio(p, c, 100),
  };
}
function sumRows(rows: Creative[]) {
  const sum = (key: keyof typeof totals.shape) =>
    rows.reduce((a, r) => a.plus(r[key]), new Decimal(0)).toNumber();
  return {
    impressions: sum("impressions"),
    clicks: sum("clicks"),
    spend: sum("spend"),
    purchases: sum("purchases"),
    revenue: sum("revenue"),
  };
}
export function aggregate(rows: Creative[]) {
  const values = sumRows(rows);
  return { ...values, currency: "USD" as const, ...metrics(values) };
}
export function display<T extends ReturnType<typeof metrics>>(
  row: T,
  digits: number,
): T {
  const copy = { ...row };
  for (const key of [
    "ctr",
    "cpc",
    "cpm",
    "cpa",
    "roas",
    "conversionRate",
  ] as const) {
    const value = row[key];
    if (value !== null) copy[key] = round(value, digits);
  }
  return copy;
}
