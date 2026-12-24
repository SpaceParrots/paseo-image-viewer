import { join } from "node:path";
import { setImmediate } from "node:timers/promises";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import contribute from "../index.server";
import { type TempDir, createTempDir, pngHeader } from "./fixtures";

let dir: TempDir;
let call: (name: string, input: object) => Promise<Record<string, unknown>>;
let stop: () => unknown;

beforeEach(async () => {
  dir = await createTempDir();
  vi.stubEnv("PASEO_HOME", join(dir.path, "home"));
  vi.spyOn(console, "error").mockImplementation(() => {});
  const handlers = new Map<string, (input: object, context: object) => unknown>();
  stop = contribute({
    handle: (contract: { name: string }, handler: (input: object, context: object) => unknown) =>
      handlers.set(contract.name, handler),
    addHook: () => () => {},
  } as unknown as PluginServerContext) as () => unknown;
  call = async (name, input) => (await handlers.get(name)?.(input, {})) as Record<string, unknown>;
  // The galleries are restored by now, so every change is saved.
  await new Promise((resolve) => setTimeout(resolve, 50));
});
afterEach(async () => {
  await stop();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await dir.remove();
});

it("keeps an image's versions when it is renamed while the galleries change", async () => {
  const show = (path: string) => call("viewer.show", { workspaceId: "ws", agentId: "chat", path, cwd: null });
  const path = await dir.write("a.png", pngHeader(1, 1), 1_700_000_000_000);
  await show(path);
  await call("image.versions", { path });
  await dir.write("a.png", pngHeader(2, 2), 1_700_000_001_000);
  await show(path);

  let renamed = false;
  const renaming = call("file.rename", { path, name: "b.png" }).then(() => {
    renamed = true;
  });
  for (let turn = 0; !renamed; turn += 1) {
    await call("gallery.focus", { workspaceId: "ws", agentId: turn % 2 ? "chat" : "other" });
    await setImmediate();
  }
  await renaming;
  const { versions } = await call("image.versions", { path: join(dir.path, "b.png") });
  expect(versions).toMatchObject([{ width: 1, name: "b.png" }]);
});
