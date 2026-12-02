import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGalleryWriter, galleryFilePath, readGalleries } from "../server/gallery-file";
import { type TempDir, createTempDir } from "./fixtures";

let dir: TempDir;
beforeEach(async () => {
  dir = await createTempDir();
});
afterEach(() => dir.remove());

describe("galleryFilePath", () => {
  it("lives inside the Paseo home", () => {
    const home = join("x", "paseo-home");
    expect(galleryFilePath({ PASEO_HOME: home })).toBe(
      join(home, "plugin-data", "paseo-image-viewer", "galleries.json"),
    );
    expect(galleryFilePath({})).toContain(join(".paseo", "plugin-data"));
  });
});

describe("readGalleries", () => {
  it("treats a missing, broken or misshapen file as an empty start", async () => {
    expect(await readGalleries(join(dir.path, "missing.json"))).toEqual({});
    expect(await readGalleries(await dir.write("broken.json", "{nope"))).toEqual({});
    // The shape of version 0.2.0, which saved one gallery per workspace.
    expect(await readGalleries(await dir.write("shape.json", '{"ws": ["/img/a.png"]}'))).toEqual({});
  });

  it("reads what was saved", async () => {
    const file = await dir.write("ok.json", '{"chat": {"workspaceId": "ws", "paths": ["/img/a.png"]}}');
    expect(await readGalleries(file)).toEqual({ chat: { workspaceId: "ws", paths: ["/img/a.png"] } });
  });
});

describe("createGalleryWriter", () => {
  it("creates the folder and writes the snapshot on flush", async () => {
    const file = join(dir.path, "nested", "galleries.json");
    const writer = createGalleryWriter(file, () => ({ chat: { workspaceId: "ws", paths: ["/img/a.png"] } }));
    writer.schedule();
    await writer.flush();
    expect(await readGalleries(file)).toEqual({ chat: { workspaceId: "ws", paths: ["/img/a.png"] } });
  });

  it("folds a burst of changes into one write of the latest state", async () => {
    const file = join(dir.path, "galleries.json");
    let paths = ["/img/a.png"];
    const snapshot = vi.fn(() => ({ chat: { workspaceId: "ws", paths } }));
    const writer = createGalleryWriter(file, snapshot);
    writer.schedule();
    writer.schedule();
    paths = ["/img/a.png", "/img/b.png"];
    await writer.flush();
    expect(snapshot).toHaveBeenCalledTimes(1);
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual({ chat: { workspaceId: "ws", paths } });
  });

  it("writes nothing when nothing changed", async () => {
    const file = join(dir.path, "galleries.json");
    await createGalleryWriter(file, () => ({})).flush();
    expect(await readGalleries(file)).toEqual({});
    await expect(readFile(file, "utf8")).rejects.toThrow();
  });

  it("writes on its own after the delay", async () => {
    const file = join(dir.path, "galleries.json");
    createGalleryWriter(file, () => ({ chat: { workspaceId: "ws", paths: ["/img/a.png"] } }), 5).schedule();
    await vi.waitFor(async () => expect(await readGalleries(file)).toEqual({ chat: { workspaceId: "ws", paths: ["/img/a.png"] } }));
  });
});
