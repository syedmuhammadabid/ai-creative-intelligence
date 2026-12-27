# Assessment traceability

Paths below are relative to the project root. The tests use the local dataset and injected providers. The separate [live OpenAI checks](ASSESSMENT-REVIEW.md#live-openai-verification) captured [analysis](samples/analysis.live.json) and [concepts](samples/concepts.live.json).

| Phase and requirement                                         | Implementation                                                                            | Verification                                                                    |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 0, 21 Discovery, local strict stack and reproducibility       | package.json, pnpm-lock.yaml, tsconfig*.json, eslint.config.js                            | Frozen clean install, typecheck, lint, format, build, compiled startup          |
| 1 Business separation                                         | src/modules/creatives/creative.service.ts, src/modules/ai/ai.service.ts                   | tests/metrics.test.ts and tests/ai.test.ts                                      |
| 2 Ten raw USD records and startup validation                  | src/data/creatives.json, src/modules/creatives/metrics.service.ts, src/app.ts             | tests/metrics.test.ts ingestion, API startup                                    |
| 3 Six ratios, zero denominators, precision, weighted totals   | src/modules/creatives/metrics.service.ts                                                  | tests/metrics.test.ts weighted totals, API filtered summaries                   |
| 4 Five ordered policies, reasons and configurable thresholds  | src/modules/creatives/classification.service.ts, src/config/env.ts                        | tests/classification.test.ts boundaries, API target overrides                   |
| 5 Filter, sort, metadata and summaries                        | src/modules/creatives/creative.service.ts                                                 | tests/api.test.ts filtered summaries, sorting and invalid queries               |
| 6 Provider interface, timeout, retry and structured output    | src/modules/ai/ai.provider.ts, src/modules/ai/openai.provider.ts                          | tests/ai.test.ts transport, retries and invalid payloads                        |
| 7 Analysis, budget constraints and evidence                   | src/modules/ai/budget.policy.ts, src/modules/ai/ai.service.ts                             | tests/assessment.test.ts, tests/ai.test.ts and API overrides                    |
| 8 Prompt isolation and data minimization                      | src/modules/ai/prompts/*.prompt.ts, src/modules/ai/prompt.builder.ts                      | AI isolated context, API objective isolation and redaction                      |
| 9 Concept fields, count, historical references and disclaimer | src/modules/ai/schemas.ts, src/modules/ai/ai.service.ts                                   | AI unsupported references, API concepts across platforms                        |
| 10 REST controllers and dependency injection                  | src/app.ts, src/modules/ai/ai.controller.ts, src/modules/creatives/creative.controller.ts | tests/api.test.ts all routes                                                    |
| 11 Errors and HTTP statuses                                   | src/middleware/error.middleware.ts, src/utils/failure.ts                                  | API malformed input, 404, 413, 415, 422, 429 and 500, AI provider failure cases |
| 12 Security and limits                                        | src/middleware/validation.middleware.ts, src/modules/ai/ai.routes.ts, src/app.ts          | API headers, limits, injection and redaction tests                              |
| 13 Automated coverage                                         | tests/*.test.ts, vitest.config.ts                                                         | pnpm test                                                                       |
| 14 Credential-free examples                                   | src/modules/ai/mock.provider.ts                                                           | API mock metadata, structured analysis and concepts                             |
| 15 Local readiness, request IDs and logs                      | src/app.ts, src/server.ts, src/utils/logger.ts                                            | API startup and correlation tests, inspect dev output                           |
| 16 Swagger and HTTP collection                                | src/docs.ts, requests.http                                                                | API docs test and compiled HTTP smoke check                                     |
| 17, 20 Architecture, assumptions and demonstration            | README.md                                                                                 | Follow the six-minute walkthrough with Swagger                                  |
| 18 Real response captures                                     | tests/samples.ts, samples/*.json                                                          | pnpm samples asserts expected status for each request                           |
| 19 Quality gates                                              | package scripts, vitest.config.ts                                                         | README verification commands and fresh install                                  |

## Implementation notes

The workspace initially held only a reference prompt. Node 24 and pnpm were available. TypeScript 6 was selected for typescript-eslint compatibility. Domain tests preceded provider and HTTP integration. After integrating both providers, the tests exercised the actual Express pipeline and a simulated OpenAI transport. The compiled service was checked separately on loopback. The dashboard in ui/ uses the same HTTP endpoints. Browser tests are in browser/dashboard.e2e.ts.

## Current v3 evidence

[Claim and provider tests](tests/evaluation.test.ts) cover contradictory summaries, mock outputs and telemetry isolation. [Live checks](tests/live-evaluation.ts) require credentials. The stored live samples document v2. [Dashboard tests](browser/dashboard.e2e.ts) exercise the typed client, including malformed responses. See the [mock walkthrough](demo/adscope.mp4).
