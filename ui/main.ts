import {
  health as healthSchema,
  report as performanceSchema,
} from "../src/contracts.js";
import { settings } from "./shared.js";
import {
  api,
  badge,
  el,
  esc,
  icon,
  icons,
  labels,
  photo,
  platforms,
  rate,
  usd,
  type Row,
} from "./shared.js";
import { bars, cards, donut, type Metric } from "./charts.js";
import { initAI } from "./workspace.js";
import type { Report } from "../src/modules/creatives/creative.service.js";
let rows: Row[] = [],
  filtered: Row[] = [],
  metric: Metric = "roas",
  sort: keyof typeof columns | null = null,
  direction = 1,
  revision = 0;
const platform = el("#platform") as HTMLSelectElement;
const dialog = document.querySelector("dialog")!;
const report = el("#report");
const exportBtn = el("#export") as HTMLButtonElement;
const logos = {
  meta: '<svg viewBox="0 0 24 24"><path fill="none" stroke="#087cff" stroke-width="3" d="M12 12C8 5 7 5 5 6S-1 18 5 18C10 18 14 1 19 6S24 23 16 16Z"/></svg>',
  google:
    '<svg viewBox="0 0 24 24"><path stroke="#fabb05" d="M12 5L4 19" stroke-width="7" stroke-linecap="round"/><path stroke="#4285f4" d="M12 5l8 14" stroke-width="7" stroke-linecap="round"/><circle cx="4" cy="19" r="3.5" fill="#34a853"/></svg>',
  tiktok:
    '<svg viewBox="0 0 24 24"><path d="M13 2h4q0 5 5 5v4q-3 0-5-2v7a7 7 0 1 1-8-7v4a3 3 0 1 0 4 3z" fill="#15151a" style="filter:drop-shadow(-1px -1px #25f4ee) drop-shadow(1px 1px #fe2c55)"/></svg>',
};
const columns = {
  creativeName: "Creative",
  platform: "Platform",
  creativeType: "Format",
  spend: "Spend",
  revenue: "Revenue",
  roas: "ROAS",
  cpa: "CPA",
  ctr: "CTR",
  classification: "Status",
};
function table() {
  const q = (el("#search") as HTMLInputElement).value.trim().toLowerCase();
  const category = (el("#category") as HTMLSelectElement).value;
  filtered = rows.filter(
    (r) =>
      (!category || r.classification === category) &&
      [r.creativeName, r.creativeId, r.creativeType, r.platform]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );
  const key = sort;
  if (key)
    filtered.sort((a, b) => {
      const x = a[key],
        y = b[key];
      if (x === y) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      return (
        direction *
        (typeof x === "number"
          ? x - Number(y)
          : String(x).localeCompare(String(y)))
      );
    });
  el("#count").textContent = String(filtered.length);
  el("thead").innerHTML = `<tr>${Object.entries(columns)
    .map(
      ([k, v]) =>
        `<th aria-sort="${key === k ? (direction === 1 ? "ascending" : "descending") : "none"}"><button data-sort="${k}">${v}${key === k ? icon(direction === 1 ? "arrow-up" : "arrow-down") : ["spend", "revenue", "roas", "cpa", "ctr"].includes(k) ? icon("arrow-up-down") : ""}</button></th>`,
    )
    .join("")}<th></th></tr>`;
  el("tbody").innerHTML =
    filtered
      .map(
        (r) =>
          `<tr data-id="${r.creativeId}"><td><button class="name" data-id="${r.creativeId}">${photo(r.creativeId)}<span>${esc(r.creativeName)}<small>${r.creativeId}</small></span></button></td><td><span class="row">${logos[r.platform]}${platforms[r.platform]}</span></td><td class="cap">${r.creativeType}</td><td>${usd(r.spend)}</td><td>${usd(r.revenue)}</td><td><strong>${rate(r.roas)}</strong></td><td>${usd(r.cpa, 2)}</td><td>${rate(r.ctr, "%")}</td><td>${badge(r.classification)}</td><td>${icon("chevron-right")}</td></tr>`,
      )
      .join("") ||
    '<tr><td colspan="10">No matching creatives. Try another search or status.</td></tr>';
  exportBtn.disabled = !filtered.length;
  icons();
}
function chart() {
  el("#chart").innerHTML = bars(rows, metric);
  el("#measure").onchange = (e) => {
    metric = (e.target as HTMLSelectElement).value as Metric;
    chart();
    el("#measure").focus();
  };
}
async function load() {
  const version = ++revision;
  exportBtn.disabled = true;
  report.innerHTML = "<p>Loading performance…</p>";
  try {
    const data: Report = await api(
      "/api/creatives/performance" +
        (platform.value ? "?platform=" + platform.value : ""),
      performanceSchema,
    );
    if (version !== revision) return;
    rows = data.creatives;
    report.innerHTML =
      cards(data) +
      `<div class="charts"><section id="chart"></section><section>${donut(rows)}</section></div>
<section class="table"><div class="row split"><h2>Creative performance <span id="count"></span></h2><div class="tools row"><label class="search">${icon("search")}<input id="search" placeholder="Search creatives..." aria-label="Search creatives"></label><label class="select">${icon("sliders-horizontal")}<select id="category" aria-label="Status"><option value="">All statuses</option>${Object.entries(
        labels,
      )
        .map(([k, v]) => `<option value="${k}">${v}</option>`)
        .join(
          "",
        )}</select></label></div></div><div class="scroll"><table><thead></thead><tbody></tbody></table></div></section>`;
    chart();
    table();
    el("#search").oninput = table;
    el("#category").onchange = table;
  } catch {
    if (version === revision) {
      report.innerHTML =
        '<p>Could not load performance.</p><button id="retry">Retry</button>';
      el("#retry").onclick = load;
    }
  }
}
function detail(r: Row) {
  const t = r.thresholds;
  const stats = {
    Spend: usd(r.spend),
    Revenue: usd(r.revenue),
    Purchases: r.purchases,
    Impressions: r.impressions.toLocaleString("en-US"),
    Clicks: r.clicks.toLocaleString("en-US"),
    CTR: rate(r.ctr, "%"),
    ROAS: rate(r.roas),
    CPA: usd(r.cpa, 2),
    CPC: usd(r.cpc, 2),
    CPM: usd(r.cpm, 2),
    Conversion: rate(r.conversionRate, "%"),
  };
  dialog.innerHTML = `<div class="row split"><div class="row">${photo(r.creativeId)}<div><h2 id="detail-title">${esc(r.creativeName)}</h2><p>${r.creativeId} · ${platforms[r.platform]} · ${r.creativeType}</p></div></div><button aria-label="Close">${icon("x")}</button></div><div class="stats">${Object.entries(
    stats,
  )
    .map(([k, v]) => `<div><small>${k}</small>${v}</div>`)
    .join(
      "",
    )}</div>${badge(r.classification)}<p>${esc(r.reasons.join(". "))}.</p><hr><p>Targets: ROAS ≥ ${t.targetRoas}× and CPA ≤ ${usd(t.targetCpa)}. Scaling ceiling: ${usd(t.scalingSpendCeiling)}.</p><p>Minimum evidence: ${t.minImpressions} impressions and ${usd(t.minEvaluationSpend)} spend. A dash means the ratio is undefined.</p>`;
  dialog.querySelector("button")!.onclick = () => dialog.close();
  dialog.showModal();
  icons();
}
report.onclick = (e) => {
  const node = (e.target as Element).closest<HTMLElement>(
    "[data-sort],[data-id],[data-filter]",
  );
  if (!node) return;
  const { sort: k, id, filter } = node.dataset;
  if (k) {
    direction =
      k === sort
        ? -direction
        : ["spend", "revenue", "roas", "ctr"].includes(k)
          ? -1
          : 1;
    sort = k as keyof typeof columns;
    table();
    el(`[data-sort="${k}"]`).focus();
  }
  if (id) detail(rows.find((r) => r.creativeId === id)!);
  if (filter) {
    const select = el("#category") as HTMLSelectElement;
    select.value = filter;
    (el("#search") as HTMLInputElement).value = "";
    table();
    select.focus();
    select.scrollIntoView({ block: "center" });
  }
};
exportBtn.onclick = () => {
  const keys = [
    "creativeId",
    "creativeName",
    "platform",
    "creativeType",
    "impressions",
    "clicks",
    "purchases",
    "spend",
    "revenue",
    "currency",
    "roas",
    "cpa",
    "ctr",
    "cpm",
    "cpc",
    "conversionRate",
    "classification",
  ] as const;
  const csv = [
    keys.join(","),
    ...filtered.map((r) =>
      keys
        .map(
          (k) =>
            '"' +
            String(r[k] ?? "")
              .replace(/^[=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    ),
  ].join("\r\n");
  const a = document.createElement("a");
  a.download = "adscope-" + (platform.value || "all") + ".csv";
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
function route() {
  const page = ["#studio", "#insights"].includes(location.hash)
    ? location.hash
    : "#overview";
  for (const link of document.querySelectorAll<HTMLAnchorElement>("nav a")) {
    link.classList.toggle("active", link.hash === page);
    el(link.hash).hidden = link.hash !== page;
  }
  window.scrollTo(0, 0);
}
platform.onchange = load;
window.onhashchange = route;
route();
icons();
load();
Promise.all([
  api("/health", healthSchema),
  api("/api/creatives/performance", performanceSchema),
  api("/openapi.json", settings),
])
  .then(([health, data, spec]) => {
    const mock = health.services.ai === "mock";
    el("#mode").textContent = mock ? "Mock AI" : "OpenAI";
    initAI(
      data.creatives,
      mock,
      spec.paths["/api/ai/generate-concepts"].post.requestBody.content[
        "application/json"
      ].schema.properties.conceptCount.maximum,
    );
  })
  .catch(() => {
    el("#mode").textContent = "AI unavailable";
    el("#studio").textContent = el("#insights").textContent =
      "Unable to load AI settings. Refresh to retry.";
  });
