import { readdir, unlink } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describeImage } from "../server/image-files";
import { VERSIONS_PER_FILE, createVersionStore } from "../server/version-store";
import { type TempDir, createTempDir, pngHeader } from "./fixtures";

const T0 = 1_700_000_000_000;

let dir: TempDir;
let root: string;
beforeEach(async () => {
  dir = await createTempDir();
  root = join(dir.path, "versions");
});
afterEach(() => dir.remove());

/** Writes a version of `name` that is `width` pixels wide and returns its description. */
async function write(name: string, width: number, modifiedAt: number) {
  return describeImage(await dir.write(name, pngHeader(width, 10), modifiedAt), null);
}

describe("version store", () => {
  it("keeps what an overwritten image was", async () => {
    const store = createVersionStore(root);
    const first = await write("a.png", 1, T0);
    await store.sync([first]);
    expect(await store.list(first)).toEqual([]);

    const second = await write("a.png", 2, T0 + 1000);
    expect(await store.list(second)).toMatchObject([{ name: "a.png", width: 1, modifiedAt: T0 }]);
    await store.sync([second]);
    const third = await write("a.png", 3, T0 + 2000);
    await store.sync([third]);
    expect((await store.list(third)).map((image) => image.width)).toEqual([2, 1]);
  });

  it("drops the versions of files no gallery lists any more", async () => {
    const store = createVersionStore(root);
    const [a, b] = [await write("a.png", 1, T0), await write("b.png", 1, T0)];
    await store.sync([a, b]);
    expect(await readdir(root)).toHaveLength(2);
    await store.sync([b]);
    expect(await readdir(root)).toHaveLength(1);
    await store.sync([]);
    expect(await readdir(root)).toEqual([]);
  });

  it("limits the versions of one file", async () => {
    const store = createVersionStore(root);
    let image = await write("a.png", 1, T0);
    for (let index = 1; index <= VERSIONS_PER_FILE + 2; index += 1) {
      await store.sync([image]);
      image = await write("a.png", index + 1, T0 + index * 1000);
    }
    await store.sync([image]);
    const versions = await store.list(image);
    expect(versions).toHaveLength(VERSIONS_PER_FILE - 1);
    expect(versions[0].width).toBe(VERSIONS_PER_FILE + 2);
  });

  it("gives up the oldest versions first when space runs out, current files last", async () => {
    // Each file is 24 bytes, so there is room for three.
    const store = createVersionStore(root, 80);
    const old = await write("old.png", 1, T0);
    await store.sync([old, await write("a.png", 1, T0 + 1000)]);
    await store.sync([old, await write("a.png", 2, T0 + 2000)]);
    const latest = await write("a.png", 3, T0 + 3000);
    await store.sync([old, latest]);
    expect((await store.list(latest)).map((image) => image.width)).toEqual([2]);
    const newOld = await write("old.png", 5, T0 + 4000);
    expect(await store.list(newOld)).toHaveLength(1);
  });

  it("uses the newest description when two chats list one file", async () => {
    const store = createVersionStore(root);
    const first = await write("a.png", 1, T0);
    await store.sync([first]);
    const second = await write("a.png", 2, T0 + 1000);
    await store.sync([second, first]);
    const third = await write("a.png", 3, T0 + 2000);
    expect((await store.list(third)).map((image) => image.width)).toEqual([2, 1]);
  });

  it("does not store a file under the time of an older version", async () => {
    const store = createVersionStore(root);
    const stale = await write("a.png", 1, T0);
    const current = await write("a.png", 2, T0 + 1000);
    await store.sync([stale]);
    expect(await store.list(current)).toEqual([]);
  });

  it("carries on past a file that is gone", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const store = createVersionStore(root);
    const [gone, b] = [await write("gone.png", 1, T0), await write("b.png", 1, T0)];
    await unlink(gone.path);
    await store.sync([gone, b]);
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
    expect(await store.list(await write("b.png", 2, T0 + 1000))).toHaveLength(1);
  });

  it("takes versions along when a file is renamed", async () => {
    const store = createVersionStore(root);
    const first = await write("a.png", 1, T0);
    await store.sync([first]);
    const second = await write("b.png", 2, T0 + 1000);
    await store.rename(first.path, second.path);
    expect(await store.list(second)).toMatchObject([{ name: "b.png", width: 1 }]);
    await store.rename(join(dir.path, "unknown.png"), first.path);
  });
});
