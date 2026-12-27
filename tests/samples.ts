import { mkdir, writeFile } from "node:fs/promises";
import request from "supertest";
import { createApp } from "../src/app.js";
import { config } from "../src/config/env.js";
import { brief, goal } from "../src/docs.js";
const api = request(createApp(config.parse({})));
const base = "/api/creatives/performance";
await mkdir("samples", { recursive: true });
const collection = [];
for (const [name, path, body, status] of [
  ["health", "/health", null, 200],
  ["performance", base, null, 200],
  ["meta", base + "?platform=meta", null, 200],
  ["sorted", base + "?sortBy=roas&order=desc", null, 200],
  ["analysis", "/api/ai/analyze", goal, 200],
  ["concepts", "/api/ai/generate-concepts", brief, 200],
  ["error", base + "?platform=unknown", null, 422],
  [
    "invalid-count",
    "/api/ai/generate-concepts",
    { ...brief, conceptCount: 0 },
    422,
  ],
] as const) {
  const response = await (
    body ? api.post(path).send(body) : api.get(path)
  ).expect(status);
  await writeFile(
    "samples/" + name + ".json",
    JSON.stringify(response.body, null, 2) + "\n",
  );
  collection.push(
    "### " +
      name +
      "\n" +
      (body ? "POST" : "GET") +
      " http://127.0.0.1:32871" +
      path +
      (body
        ? "\nContent-Type: application/json\n\n" + JSON.stringify(body, null, 2)
        : ""),
  );
}
await writeFile("requests.http", collection.join("\n\n") + "\n");
