import { EventEmitter } from "node:events";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { docs } from "../src/docs.js";

const { exists, listen, info, error } = vi.hoisted(() => ({
  exists: vi.fn(),
  listen: vi.fn(),
  info: vi.fn(),
  error: vi.fn(),
}));
vi.mock("node:fs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:fs")>()),
  existsSync: exists,
}));
vi.mock("../src/app.js", () => ({ createApp: () => ({ listen }) }));
vi.mock("../src/utils/logger.js", () => ({ log: { info, error } }));

const originalCode = process.exitCode;
let server: EventEmitter;
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  exists.mockReturnValue(false);
  server = new EventEmitter();
  listen.mockReturnValue(server);
  vi.stubEnv("PORT", "32871");
  vi.stubEnv("AI_MODE", "mock");
  vi.stubEnv("AI_PROVIDER", "mock");
});
afterEach(() => {
  process.exitCode = originalCode;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
test("loads local settings before binding and logs success only after listening", async () => {
  exists.mockReturnValue(true);
  const load = vi.spyOn(process, "loadEnvFile").mockImplementation(() => {
    vi.stubEnv("PORT", "34900");
  });
  await import("../src/server.js");
  expect(load).toHaveBeenCalledOnce();
  expect(listen).toHaveBeenCalledWith(34900, "127.0.0.1");
  expect(info).not.toHaveBeenCalled();
  server.emit("listening");
  expect(info).toHaveBeenCalledWith(
    { port: 34900, provider: "mock" },
    "listening",
  );
});
test.each([
  ["EADDRINUSE", "is in use"],
  ["EACCES", "Cannot listen"],
])(
  "bind failure %s sets exit status and logs safe diagnostics",
  async (code, message) => {
    await import("../src/server.js");
    server.emit("error", Object.assign(new Error("sensitive"), { code }));
    expect(process.exitCode).toBe(1);
    expect(info).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(
      { port: 32871, code },
      expect.stringContaining(message),
    );
    expect(JSON.stringify(error.mock.calls)).not.toContain("sensitive");
  },
);
test.each([
  ["PORT", "0", ["PORT"]],
  ["AI_MODE", "live", []],
])("rejects invalid %s before binding", async (key, value, path) => {
  vi.stubEnv(key, value);
  await import("../src/server.js");
  expect(process.exitCode).toBe(1);
  expect(listen).not.toHaveBeenCalled();
  expect(error.mock.calls[0][0].issues).toContainEqual({
    path,
    reason: expect.any(String),
  });
});
test("unreadable environment files fail safely without disclosing the cause", async () => {
  exists.mockReturnValue(true);
  vi.spyOn(process, "loadEnvFile").mockImplementation(() => {
    throw Error("private path");
  });
  await import("../src/server.js");
  expect(listen).not.toHaveBeenCalled();
  expect(process.exitCode).toBe(1);
  expect(error).toHaveBeenCalledOnce();
  expect(JSON.stringify(error.mock.calls)).not.toContain("private path");
});
test("OpenAPI preserves response schemas when sample files are absent", () => {
  const response =
    docs(10).paths["/health"].get.responses[200].content["application/json"];
  expect(response.schema).toHaveProperty("properties.status");
  expect(response.example).toBeUndefined();
});
