import type { Report } from "../src/modules/creatives/creative.service.js";
import { icon, labels, rate, usd, esc, type Row } from "./shared.js";
export function cards({ summary: s, creatives: rows }: Report) {
  const t = rows[0]?.thresholds;
  const list = [
    ["wallet", "Total spend", usd(s.spend), rows.length + " creatives"],
    [
      "shopping-bag",
      "Total revenue",
      usd(s.revenue),
      s.purchases.toLocaleString("en-US") + " purchases",
    ],
    [
      "chart-no-axes-combined",
      "ROAS",
      rate(s.roas),
      t ? "Target " + rate(t.targetRoas) : "Return on ad spend",
    ],
    [
      "target",
      "Cost per acquisition",
      usd(s.cpa, 2),
      t ? "Target " + usd(t.targetCpa, 2) : "Per purchase",
    ],
  ];
  return `<div class="cards">${list.map(([symbol, label, value, detail]) => `<section><div class="row"><span class="symbol">${icon(symbol)}</span>${label}</div><div class="row number">${value}<small>${detail}</small></div></section>`).join("")}</div>`;
}
export const measures = {
  roas: "ROAS",
  cpa: "CPA",
  ctr: "CTR",
  spend: "Spend",
  revenue: "Revenue",
};
export type Metric = keyof typeof measures;
export function bars(rows: Row[], key: Metric) {
  const t = rows[0]?.thresholds;
  const target =
    key === "roas" ? t?.targetRoas : key === "cpa" ? t?.targetCpa : undefined;
  const fmt = (v: number | null) =>
    key === "roas"
      ? rate(v)
      : key === "ctr"
        ? rate(v, "%")
        : usd(v, key === "cpa" ? 2 : 0);
  const max = Math.max(1, target ?? 0, ...rows.map((r) => r[key] ?? 0));
  const step = Math.ceil(max / 4);
  const pos = (v: number) => (100 * v) / (step * 4);
  const ticks = Array.from(
    { length: 5 },
    (_, i) =>
      `<div class="gridline" style="bottom:${25 * i}%"><span>${key === "roas" ? i * step + "×" : key === "ctr" ? i * step + "%" : usd(i * step)}</span></div>`,
  ).join("");
  return `<div class="row split"><h2>${measures[key]} by creative</h2><select aria-label="Chart metric" id="measure">${Object.entries(
    measures,
  )
    .map(
      ([k, v]) =>
        `<option value="${k}" ${k === key ? "selected" : ""}>${v}</option>`,
    )
    .join("")}</select></div>
<div class="plot ${key}">${ticks}${target ? `<div class="goal" style="bottom:${pos(target)}%"><span>Target ${fmt(target)}</span></div>` : ""}
${rows.map((r) => `<button data-id="${r.creativeId}" aria-label="${esc(r.creativeName)} ${fmt(r[key])}"><span class="column" style="height:${pos(r[key] ?? 0)}%"><strong>${fmt(r[key])}</strong></span><small><span>${r.creativeId.slice(0, -2)}</span>${r.creativeId.slice(-2)}</small><span class="tip">${esc(r.creativeName)} · ${fmt(r[key])}</span></button>`).join("")}</div>`;
}
export function donut(rows: Row[]) {
  let start = 0;
  const counts = Object.entries(labels).map(([key, title]) => ({
    key,
    title,
    n: rows.filter((r) => r.classification === key).length,
  }));
  const slices = counts
    .map(({ n, key }) => {
      if (!n) return "";
      const length = (100 * n) / rows.length;
      const slice = `<circle class="${key}" cx="60" cy="60" r="49" fill="none" stroke="var(--color)" stroke-width="15" pathLength="100" stroke-dasharray="${length === 100 ? 100 : length - 0.65} 100" stroke-dashoffset="${-start}" />`;
      start += length;
      return slice;
    })
    .join("");
  return `<h2>Creative breakdown</h2><div class="breakdown"><div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true">${slices}</svg><div>${rows.length}<small>Creatives</small></div></div><div class="legend">${counts.map(({ key, title, n }) => `<button class="${key}" data-filter="${key}"><b></b>${title}<strong>${n}</strong></button>`).join("")}</div></div>`;
}
