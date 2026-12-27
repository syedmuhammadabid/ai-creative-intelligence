import { z } from "zod";
import { failure } from "../src/contracts.js";
import {
  createIcons,
  LayoutDashboard,
  Sparkles,
  Layers,
  BookOpen,
  Download,
  Globe,
  Wallet,
  ChartNoAxesCombined,
  Target,
  ShoppingBag,
  Search,
  SlidersHorizontal,
  ArrowUpDown,
  ArrowDown,
  ArrowUp,
  ChevronRight,
  X,
  Copy,
  Check,
  Lightbulb,
  Send,
  ArrowUpRight,
  Info,
  Users,
  TriangleAlert,
  RefreshCw,
} from "lucide";
import type { Report } from "../src/modules/creatives/creative.service.js";
export type Row = Report["creatives"][number];
export const icons = () =>
  createIcons({
    icons: {
      LayoutDashboard,
      Sparkles,
      Layers,
      BookOpen,
      Download,
      Globe,
      Wallet,
      ChartNoAxesCombined,
      Target,
      ShoppingBag,
      Search,
      SlidersHorizontal,
      ArrowUpDown,
      ArrowDown,
      ArrowUp,
      ChevronRight,
      X,
      Copy,
      Check,
      Lightbulb,
      Send,
      ArrowUpRight,
      Info,
      Users,
      TriangleAlert,
      RefreshCw,
    },
  });
export const icon = (s: string) => `<i data-lucide="${s}"></i>`;
export const el = (s: string) => document.querySelector<HTMLElement>(s)!;
export const esc = (v: string) =>
  v
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const usd = (n: number | null, decimals = 0) =>
  n === null
    ? "—"
    : n.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: decimals,
        maximumFractionDigits: 2,
      });
export const rate = (n: number | null, s = "×") =>
  n === null ? "—" : n.toFixed(2) + s;
export const labels = {
  winning: "Winning",
  scaling_opportunity: "Scaling opportunity",
  average: "Average",
  underperforming: "Underperforming",
  insufficient_data: "Insufficient data",
};
export const badge = (k: Row["classification"]) =>
  `<span class="badge ${k}"><b></b>${labels[k]}</span>`;
export const platforms = { meta: "Meta", google: "Google", tiktok: "TikTok" };
export function photo(id: string) {
  const i = Number(id.slice(3)) - 1;
  return `<span class="photo" style="background-position:${(i % 5) * 25}% ${Math.floor(i / 5) * 100}%"></span>`;
}
export const settings = z.object({
  paths: z.object({
    "/api/ai/generate-concepts": z.object({
      post: z.object({
        requestBody: z.object({
          content: z.object({
            "application/json": z.object({
              schema: z.object({
                properties: z.object({
                  conceptCount: z.object({ maximum: z.int().positive() }),
                }),
              }),
            }),
          }),
        }),
      }),
    }),
  }),
});
export async function api<T>(
  path: string,
  schema: z.ZodType<T>,
  body?: object,
): Promise<T> {
  const response = await fetch(
    path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const json: unknown = await response.json();
  if (!response.ok) {
    const parsed = failure.safeParse(json);
    if (!parsed.success) throw Error("Request failed · " + response.status);
    const { error, requestId } = parsed.data;
    throw Error(
      error.message +
        " · " +
        response.status +
        " " +
        error.details.map((d) => d.field).join(", ") +
        " · " +
        requestId,
    );
  }
  const envelope = z
    .object({ success: z.literal(true), data: z.unknown() })
    .safeParse(json);
  const parsed = schema.safeParse(
    path.startsWith("/api/") ? envelope.data?.data : json,
  );
  if (!parsed.success)
    throw Error("Unexpected response format. Refresh and try again.");
  return parsed.data;
}
