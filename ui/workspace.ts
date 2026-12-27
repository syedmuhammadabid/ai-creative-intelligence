import { z } from "zod";
import { analysisResult, conceptResult } from "../src/contracts.js";
import {
  api,
  badge,
  el,
  esc,
  icon,
  icons,
  photo,
  platforms,
  rate,
  usd,
  type Row,
} from "./shared.js";
// Support an already-running v2 server while the bundled dashboard is updated.
const legacyMetadata = z.object({
  mode: z.enum(["mock", "live"]),
  promptVersion: z.enum(["analysis-v2", "concepts-v2"]),
});
const legacyInsights = analysisResult.shape.insights.element
  .omit({ experiment: true })
  .extend({ experiment: z.undefined().optional() });
const analysisResponse = z.union([
  analysisResult,
  analysisResult.extend({
    metadata: legacyMetadata,
    insights: z.array(legacyInsights).min(1),
  }),
]);
const conceptResponse = z.union([
  conceptResult,
  conceptResult.extend({ metadata: legacyMetadata }),
]);
type Analysis = z.infer<typeof analysisResponse>;
type Concept = z.infer<typeof conceptResult>["concepts"][number];
function insights(data: Analysis, names: Map<string, string>) {
  const rank = { high: 0, medium: 1, low: 2 };
  return `<section class="summary"><h2>${icon("sparkles")} Performance summary</h2><p>${esc(data.summary[0].toUpperCase() + data.summary.slice(1))}</p><p>${esc(data.notice)}</p></section>${data.insights
    .sort((a, b) => rank[a.priority] - rank[b.priority])
    .map((i) => {
      const b = data.budgetRecommendations.find(
        (x) => x.creativeId === i.creativeId,
      )!;
      return `<section><div class="row split"><div class="row">${photo(i.creativeId)}<div><h2>${esc(names.get(i.creativeId)!)}</h2><small>${i.creativeId} · ${i.priority} priority</small></div></div>${badge(i.classification)}</div><div class="evidence">Spend ${usd(b.currentSpend)} &nbsp; · &nbsp; ROAS ${rate(i.evidence.roas)} &nbsp; · &nbsp; CPA ${usd(i.evidence.cpa, 2)}</div><p>${esc(i.observation)}</p><h3>${esc(i.recommendation)}</h3>${i.experiment ? "<p><strong>Test hypothesis</strong> · " + esc(i.experiment) + "</p>" : ""}<details><summary>Budget guidance · ${b.action.replaceAll("_", " ")}</summary><p>${esc(b.rationale)}</p><small>Confidence: ${b.confidence} · Priority: ${b.priority}</small></details></section>`;
    })
    .join(
      "",
    )}<section><h2>Risks to monitor</h2>${data.risks.map((v) => `<p>${esc(v)}</p>`).join("")}</section>`;
}
function conceptsView(items: Concept[], names: Map<string, string>) {
  return items
    .map(
      (c, i) =>
        `<section><div class="row split"><small>CONCEPT ${String(i + 1).padStart(2, "0")} · ${c.format.toUpperCase()}</small><button data-copy="${i}">${icon("copy")} Copy brief</button></div><h2>${esc(c.title)}</h2><p>${esc(c.marketingAngle)}</p><blockquote>${esc(c.openingHook)}</blockquote><h3>${esc(c.headline)}</h3><p>${esc(c.primaryCopy)}</p><strong>${esc(c.callToAction)}</strong><hr><h3>Visual direction</h3><p>${esc(c.visualDirection)}</p><details><summary>Image generation prompt</summary><p>${esc(c.imageGenerationPrompt)}</p></details><h3>Why test this?</h3><p>${esc(c.rationale)}</p><div class="refs">${c.supportingCreativeIds.map((id) => `<span class="row">${photo(id)}${id} · ${esc(names.get(id)!)}</span>`).join("")}</div><small>${esc(c.label)}</small></section>`,
    )
    .join("");
}
export function initAI(rows: Row[], mock: boolean, max = 10) {
  const names = new Map(rows.map((r) => [r.creativeId, r.creativeName]));
  const field = (
    name: string,
    label: string,
    value: string | number,
    extra = "",
  ) =>
    `<label>${label}<input required name="${name}" value="${esc(String(value))}" ${typeof value === "number" ? 'type="number"' : 'minlength="2" maxlength="300"'} ${extra}></label>`;
  const t = rows[0].thresholds;
  for (const studio of [false, true]) {
    const root = el(studio ? "#studio" : "#insights");
    const action = studio ? "Generate concepts" : "Analyze performance";
    root.innerHTML = `<div class="heading"><h1>${studio ? "Concept studio" : "AI insights"}</h1><p>${studio ? "Turn historical evidence into new creative briefs." : "Review recommendations against your acquisition and return targets."}</p></div><div class="workspace"><section><h2>${studio ? "Creative brief" : "Analysis settings"}</h2><form>${studio ? field("product", "Product", "Premium Performance Polo Shirt") + field("targetAudience", "Target audience", "Men aged 25–45") : ""}<label>Platform<select name="platform">${studio ? "" : '<option value="">All platforms</option>'}${Object.entries(
      platforms,
    )
      .map(([k, v]) => `<option value="${k}">${v}</option>`)
      .join(
        "",
      )}</select></label>${field("objective", "Objective", studio ? "Increase online purchases" : "Improve ROAS and reduce acquisition costs")}${studio ? field("brandTone", "Brand tone", "Premium and modern") + field("conceptCount", "Number of concepts", Math.min(2, max), `min="1" max="${max}"`) : field("targetRoas", "Target ROAS (×)", t.targetRoas, 'min="0.000001" max="1000000" step="any"') + field("targetCpa", "Target CPA (USD)", t.targetCpa, 'min="0.000001" max="1000000" step="any"')}<button class="primary">${icon("sparkles")}${action}</button><small>${mock ? "Mock AI · Offline example output" : "OpenAI · Your brief and metrics will be sent to OpenAI. Usage charges may apply."}</small></form></section><div class="results" aria-live="polite"><section class="empty">${icon(studio ? "layers" : "sparkles")}<h2>${studio ? "Ready for your brief" : "Ready to analyze"}</h2><p>${studio ? "Generate ideas to review hooks, copy and visual direction." : "Run an analysis to review evidence and budget guidance."}</p></section></div></div>`;
    const form = root.querySelector("form")!;
    const results = root.querySelector<HTMLElement>(".results")!;
    const button = form.querySelector("button")!;
    form.oninput = () => {
      results.innerHTML =
        "<section>Settings changed. Submit to refresh the results.</section>";
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const payload: Record<string, string | number> = {};
      for (const [k, v] of new FormData(form))
        if (v)
          payload[k] = ["targetRoas", "targetCpa", "conceptCount"].includes(k)
            ? Number(v)
            : String(v);
      for (const control of form.elements)
        (control as HTMLInputElement).disabled = true;
      results.innerHTML =
        "<section>Generating and checking evidence…</section>";
      try {
        const data = studio
          ? await api("/api/ai/generate-concepts", conceptResponse, payload)
          : await api("/api/ai/analyze", analysisResponse, payload);
        const m = data.metadata;
        const stats = !("latencyMs" in m)
          ? [m.mode, m.promptVersion]
          : [
              m.model ?? (m.mode === "live" ? "OpenAI" : "Mock AI"),
              m.promptVersion,
              m.latencyMs + " ms",
              m.usage ? m.usage.total_tokens + " tokens" : "",
              m.attempts > 1 ? m.attempts + " attempts" : "",
            ].filter(Boolean);
        results.innerHTML =
          "<small>" +
          esc(stats.join(" · ")) +
          "</small>" +
          ("concepts" in data
            ? conceptsView(data.concepts, names)
            : insights(data, names));
        if ("concepts" in data)
          results.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach(
            (b) =>
              (b.onclick = async () => {
                try {
                  await navigator.clipboard.writeText(
                    Object.entries(data.concepts[Number(b.dataset.copy)])
                      .map(([k, v]) => k + ": " + v)
                      .join("\n"),
                  );
                  b.textContent = "Copied";
                } catch {
                  b.textContent = "Clipboard unavailable";
                }
              }),
          );
        icons();
      } catch (error) {
        results.innerHTML = `<section role="alert"><h2>Unable to complete request</h2><p>${esc(String(error))}</p><p>Check the brief or try again later.</p></section>`;
      } finally {
        for (const control of form.elements)
          (control as HTMLInputElement).disabled = false;
      }
    };
    if (!studio) {
      el("#overview .primary").onclick = () => {
        const selection = (el("#platform") as HTMLSelectElement).value;
        const target = form.querySelector("select")!;
        if (target.value !== selection) {
          target.value = selection;
          target.dispatchEvent(new Event("input", { bubbles: true }));
          delete root.dataset.used;
        }
      };
      const auto = () => {
        if (mock && !root.hidden && !root.dataset.used) {
          root.dataset.used = "yes";
          button.click();
        }
      };
      window.addEventListener("hashchange", auto);
      auto();
    }
  }
  icons();
}
