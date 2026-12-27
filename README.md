# Creative Intelligence

[Watch the 5-minute dashboard walkthrough](demo/adscope.mp4) · [Quality checks](../../actions/workflows/quality.yml) · [Technical assessment](ASSESSMENT-REVIEW.md)

The captioned walkthrough uses mock mode and synthetic narration. Start with Meta performance, compare budget decisions with observed results, then generate two untested concepts.

## Evaluating AI changes

Run `pnpm eval:ai` for labelled claim checks, platform-specific mock responses and concurrent request isolation. These cases also run in the full suite. GitHub Actions runs the checks and Chromium tests without paid credentials.

For a paid check of the current v3 code, set OPENAI_API_KEY in the ignored .env file, select live mode with the OpenAI provider and run `pnpm eval:live`. This exercises both routes in process independently of any older server. Review experiments and creative copy for relevance before acting on them.

Response metadata reports provider latency including retries, attempts, model and token usage when available. Missing usage is unknown. The dashboard validates responses against shared TypeScript and Zod contracts. The English claim checks catch selected contradictions and guarantees. They cannot establish that arbitrary prose is true.

## Interview dashboard

After starting the app, open [Adscope](http://127.0.0.1:32871/). Express serves the API and the dashboard together. The TypeScript client uses local Inter fonts, Lucide icons and generated illustrative thumbnails. The photos are placeholders for the ten historical records. They are not the original ads.

1. **Overview** — Select Meta and inspect CR-005 in the bar chart. Compare it with CR-008 to explain why minimum evidence comes first. Switch between ROAS, CPA, CTR, spend and revenue. The platform controls the entire overview. The legend, search, status and column sorting affect the table and its CSV export.
2. **AI Insights** — Use the orange shortcut to transfer your platform selection. Mock mode runs on first visit. Expand budget guidance and change target ROAS to 6 to see CR-001 move to average. Live requests require a button press.
3. **Concept Studio** — Generate two briefs, open the image prompts and review the historical references. Copy a brief for discussion. Concepts are text suggestions with no measured performance.

Run `pnpm ui` after client edits or restart `pnpm dev`. The build bundles UI assets into public/assets. Keep the public folder beside dist for compiled runs. Run `pnpm test:ui` for Playwright browser tests using a separate mock server on port 32879. Tests use installed Edge on Windows or Playwright Chromium elsewhere. Install the latter with `pnpm exec playwright install chromium` if needed.

Compare ten historical ecommerce creatives across Meta, Google and TikTok, inspect the evidence behind budget decisions, and generate untested campaign ideas. This local Express 5 service uses strict TypeScript, Zod, Decimal.js and Pino. It needs no database or paid account.

## First run

Use Node 24 LTS and pnpm 11.17.0 from the project root. The lockfile pins dependencies. Installation requires registry access or a populated pnpm cache.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [Swagger UI](http://127.0.0.1:32871/docs/) or [OpenAPI JSON](http://127.0.0.1:32871/openapi.json). The [HTTP collection](requests.http) works with VS Code REST Client or JetBrains HTTP Client. Stop with Ctrl+C. For compiled execution run `pnpm build` then `pnpm start`. Rebuild after editing the dataset.

No environment file is required. To customize, copy [.env.example](.env.example) to .env and restart. Existing shell variables take precedence. Never commit .env.

| Setting                                                        | Default and meaning                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PORT                                                           | 32871, bound to 127.0.0.1                                                                                                                                                                                                                                                                                                             |
| AI_MODE / AI_PROVIDER                                          | mock / mock for deterministic local templates                                                                                                                                                                                                                                                                                         |
| OPENAI_API_KEY / OPENAI_MODEL                                  | Blank. For live generation set both, AI_MODE=live and AI_PROVIDER=openai. Choose a model available to your account supporting Chat Completions with strict [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs). Live requests send selected metrics and the brief to OpenAI and may incur charges. |
| TIMEOUT_MS                                                     | 45000 per attempt                                                                                                                                                                                                                                                                                                                     |
| AI_LIMIT / MAX_CONCEPTS                                        | 20 AI requests per IP per minute across both routes, 10 ideas per request (configurable up to 20)                                                                                                                                                                                                                                     |
| CORS_ORIGIN                                                    | Omitted disables cross-origin access. Supply an exact origin including scheme and port without trailing slash.                                                                                                                                                                                                                        |
| PRECISION                                                      | 2 decimal places for ratios, range 0–8                                                                                                                                                                                                                                                                                                |
| CLASSIFICATION_STRATEGY                                        | conservative is the sole supported policy. Extend the config enum and classifier together to add a strategy.                                                                                                                                                                                                                          |
| TARGET_ROAS / TARGET_CPA                                       | 3 and USD 30                                                                                                                                                                                                                                                                                                                          |
| MIN_IMPRESSIONS / MIN_EVALUATION_SPEND / SCALING_SPEND_CEILING | 1000, USD 100 and USD 250                                                                                                                                                                                                                                                                                                             |

## Request lifecycle

The [Express app](src/app.ts) mounts the [creative routes](src/modules/creatives/creative.routes.ts) and [AI routes](src/modules/ai/ai.routes.ts). Each router pairs a schema with a controller through [validation middleware](src/middleware/validation.middleware.ts). Controllers handle HTTP responses and services own the business rules. Both modules use the same creative service, so AI analysis starts with the same metrics and classifications shown in the dashboard. The [prompt builder](src/modules/ai/prompt.builder.ts) prepares the model context. Failures flow through [shared error handling](src/middleware/error.middleware.ts).

```mermaid
flowchart LR
  JSON[Local JSON] --> V[Startup validation]
  V --> D[In-memory rows]
  HTTP[Request ID and security controls] --> Z[Validate input]
  Z --> P[Select rows and calculate metrics]
  D --> P
  P --> C[Classify and aggregate raw totals]
  C --> R[Sort and serialize performance]
  C --> A[Versioned task prompt]
  A --> M[Mock or OpenAI]
  M --> S[Validate schema and verify against selected rows]
  S --> O[Return grounded output or controlled error]
```

The app factory accepts a provider and dataset for isolated tests. Invalid rows stop startup. Check the reported field path and issue, fix the source, and restart. Each row needs a unique CR-number ID, supported format and platform, USD amounts in cents or whole dollars, and nonnegative integer counts with purchases ≤ clicks ≤ impressions. Combined totals must also fit the supported limits of one trillion USD per monetary field and safe integers for counts. The service computes fresh records without modifying the source.

## API guide

| Route                          | Behavior                                                                                                                                                               | Captured response                                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| GET /health                    | Application and dataset readiness. Live provider availability is unchecked so an outage leaves performance available.                                                  | [Health](samples/health.json)                                                                       |
| GET /api/creatives/performance | Optional platform meta, google or tiktok. Optional sortBy roas or cpa, order asc or desc (default desc when sorting). Ties retain input order. Nulls always sort last. | [Full](samples/performance.json), [Meta](samples/meta.json), [Descending ROAS](samples/sorted.json) |
| POST /api/ai/analyze           | Required objective. Optional platform, targetRoas and targetCpa (positive numbers up to one million). Overrides affect this request only.                              | [Live](samples/analysis.live.json) · [Mock](samples/analysis.json)                                  |
| POST /api/ai/generate-concepts | Required product, targetAudience, platform, objective, brandTone and integer conceptCount from 1 through MAX_CONCEPTS.                                                 | [Live](samples/concepts.live.json) · [Mock](samples/concepts.json)                                  |

Send JSON. Free text is trimmed to 2–300 characters. Controls, angle brackets, explicit CR-number references and common credential patterns are rejected. Input schemas reject unknown fields. An empty selection has zero totals and null ratios. AI needs at least one selected record.

```http
GET /api/creatives/performance?platform=meta&sortBy=roas&order=desc

POST /api/ai/analyze
Content-Type: application/json

{"platform":"meta","objective":"Improve ROAS and reduce acquisition costs","targetRoas":3,"targetCpa":30}

POST /api/ai/generate-concepts
Content-Type: application/json

{"product":"Premium Performance Polo Shirt","targetAudience":"Men aged 25-45","platform":"meta","objective":"Increase online purchases","brandTone":"Premium and modern","conceptCount":2}
```

Success returns success=true and data except for standalone health. Both summary and platformSummary use the filtered selection. Metadata retains the full row count. The full response's summary is shown below.

```json
{
  "impressions": 990800,
  "clicks": 27870,
  "spend": 10415,
  "purchases": 470,
  "revenue": 39535,
  "currency": "USD",
  "ctr": 2.81,
  "cpc": 0.37,
  "cpm": 10.51,
  "cpa": 22.16,
  "roas": 3.8,
  "conversionRate": 1.69
}
```

## Live OpenAI submission samples

### Revised live reliability check

Five paired rounds against the running server on 28 December 2026 (UTC+05) returned **10/10 validated HTTP 200 responses** using gpt-6-luna. Analysis passed 5/5 on the first attempt. Concepts passed 4/5 on the first attempt and 5/5 overall. One concept request took two attempts and 18.26 seconds. No HTTP 502 surfaced. This small run used the same Meta examples each time. See the [round-by-round results](ASSESSMENT-REVIEW.md#revised-live-results).

Run `pnpm eval:live --running` once per round to check both routes on localhost port 32871 without replacing samples. This makes paid requests and prints endpoint status and metadata. A failed check exits nonzero.

### Archived examples

Both saved responses returned HTTP 200 in live mode using gpt-6-luna. Before the recovery change, across seven requests, four passed and three returned HTTP 502 for invalid output. The saved files show successful examples. Latency and usage below cover only those individual requests.

To refresh both files from the running live server on port 32871, use `pnpm eval:live --capture`. This makes paid requests. Both responses must pass before either file is written. A 502 leaves the previous samples in place. Review new copy and check for sensitive content before publishing.

- [Performance analysis](samples/analysis.live.json) — analysis-v3 returned five Meta insights with experiments, five budget decisions and three risks in 11,649 ms using 2,533 tokens. The model selected gradual tests for CR-001, CR-005 and CR-010, reduced exposure for CR-002 and a hold for CR-008. I checked every classification, spend, ROAS and CPA against the Meta performance endpoint.
- [Concept generation](samples/concepts.live.json) — concepts-v3 returned the video “One Polo, Three Plans” and carousel “The Details in the Look” in 8,874 ms using 1,916 tokens. Both had distinct hooks, references to existing Meta creatives and an explicit untested label.

To repeat the check, configure live mode before startup and send the analysis and concepts requests in [requests.http](requests.http). Verify the mode and prompt version in each response. Wording, choices and risk counts may vary. The health route alone does not test OpenAI connectivity. The [assessment report](ASSESSMENT-REVIEW.md) describes the checks and their limits.

## Reproducing the decision

Sum raw quantities first for each selection or platform. Divide once using the same functions as individual rows. For example, overall ROAS is 39535 / 10415 and CPA is 10415 / 470. Averaging creative ratios would give small tests the same weight as mature campaigns.

| Metric              | Formula                    |
| ------------------- | -------------------------- |
| CTR (%)             | clicks / impressions × 100 |
| CPC (USD)           | spend / clicks             |
| CPM (USD)           | spend / impressions × 1000 |
| CPA (USD)           | spend / purchases          |
| ROAS (multiple)     | revenue / spend            |
| Conversion rate (%) | purchases / clicks × 100   |

A zero divisor yields null. Decimal arithmetic limits floating-point drift. Sorting, decisions and evidence checks use unrounded JS numbers. Only returned ratios are rounded half up. JSON numbers omit insignificant trailing zeros.

Policy in precedence order, with defaults below. The spend ceiling split is an explicit business interpretation of the assessment. Both targets must hold for the first two eligible positive outcomes.

1. **insufficient_data** if impressions < 1000 or spend < 100. CR-008 has 800 impressions and $15 spend, so its missing CPA cannot determine its class.
2. **scaling_opportunity** if ROAS ≥ 3, defined CPA ≤ 30 and spend ≤ 250.
3. **winning** if both targets hold above $250 spend.
4. **underperforming** if ROAS < 3 and CPA is missing or above 30.
5. **average** for remaining mixed signals.

## Generative boundaries

The versioned [analyst](src/modules/ai/prompts/analysis.prompt.ts) and [strategist](src/modules/ai/prompts/concepts.prompt.ts) prompts receive selected historical evidence, goals and a delimited JSON brief in a separate user message. No environment object, file tools or credentials are provided to the model. The provider sends the key only as an authorization header. Input screening detects common credential patterns, including assigned passwords and tokens. Never paste sensitive data. Briefs are shared with the configured provider in live mode. Mock mode generates local examples with metadata.mode=mock. It follows fixed templates and cannot reason about arbitrary objectives.

OpenAI uses a strict JSON schema. For analysis it returns an interpretation, risks, and a proposed experiment, priority, confidence level and permitted strategy ID per creative. The [budget policy](src/modules/ai/budget.policy.ts) maps those selections to controlled experiments. TypeScript supplies spend, observations, reasons and metrics. This deliberately limits the range of actions the model can propose. Narrative text still needs human review. Both paths pass independent Zod checks. Analysis must cover every selected ID once in each list. Classification, spend and exact ROAS/CPA must match trusted rows. Prose is restricted to qualitative advice. No proposed amount is justified by these data. Gradual trials require positive classifications and insufficient evidence requires holding. Monitor results before further allocation. Revenue alone cannot establish profit.

Concepts require the requested count, distinct titles and hooks, and unique in-scope references per concept. Each carries **AI-generated suggestion — performance not yet validated.** Supporting IDs identify historical comparisons. The schema provides no measured outcomes for new work. Text filters catch common performance claims, but they cannot verify every sentence or product claim.

## Reliability and limits

- Requests carry X-Request-ID. Pino logs method, status, latency, provider operations and safe validation diagnostics. Use requestId to correlate [validation errors](samples/error.json) and [invalid counts](samples/invalid-count.json).
- HTTP 400 malformed JSON, 404 route or selection missing, 413 over 16 KiB, 415 unsupported encoding, 422 invalid parameters, 429 local throttle, 500 unexpected error, 502 invalid provider output, 503 unavailable provider including credentials or exhausted upstream throttling, 504 timeout.
- At most three attempts for network failures, timeouts, 408, 429 and server errors. Delays start at 300 and 600 ms. Longer numeric or HTTP-date Retry-After values up to five seconds are honored. Larger values fail fast. Permanent client errors, refusals, filtered completions and unreadable envelopes fail immediately. For a schema or policy rejection in live mode, the service requests one fresh generation if the shared three-attempt limit permits. The correction includes only the failed field or category. Every validation runs again. Repeated invalid output returns 502. Regeneration can incur additional charges. Attempts and latency cover the whole operation, while usage describes the final response only. The timeout applies separately to each attempt. The default retry schedule can occupy a request for over two minutes.
- Local trusted reviewers only. No authentication. Helmet, CORS and process-local throttling are insufficient for public hosting. Keep private information out of briefs. Prompt isolation and pattern checks reduce injection risk but cannot prove natural-language accuracy, originality, compliance or immunity to manipulation. Review text before use and render as plain text.
- Snapshot data lacks time series, margins and experimental controls. Future work could add time-window comparisons, human approval tracking, authenticated access and shared rate limits if the trust boundary expands.

## Verification and six-minute walkthrough

Run `pnpm lint`, `pnpm typecheck`, `pnpm format` (check only), `pnpm test` and `pnpm build`. Vitest enforces 85% global coverage across lines, branches, functions and statements. Supertest needs loopback access. Tests use injected transports without keys or external AI. Regenerate default examples and the collection with `pnpm samples`. Timestamps and correlation IDs change. See the [traceability matrix](TRACEABILITY.md).

1. **Minute 1** Start in mock mode, open Swagger and run health.
2. **Minute 2** Compare CR-001 with [source rows](src/data/creatives.json) and show weighted totals.
3. **Minute 3** Filter Meta and sort descending ROAS. Contrast CR-005, CR-001, CR-002 and CR-008.
4. **Minute 4** Run the analysis example and inspect evidence, confidence and risks. Repeat with targetRoas 6. CR-001 becomes average because CPA passes while ROAS misses. No default row is average.
5. **Minute 5** Generate two ideas and inspect the historical IDs and untested labels.
6. **Minute 6** Try the invalid count request, inspect the error ID and demonstrate rejection of fabricated evidence in the AI tests.
