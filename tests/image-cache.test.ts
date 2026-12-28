import { describe, expect, it, vi } from "vitest";
import { createImageCache } from "../client/image-cache";

const image = (name: string, modifiedAt = 1) => ({ path: `/${name}`, modifiedAt });

function readers({ original = false } = {}) {
  return {
    image: vi.fn(async ({ path }: { path: string }) => ({ mimeType: "image/png", base64: `full${path}` })),
    thumbnail: vi.fn(async ({ path }: { path: string }) => ({ mimeType: "image/png", base64: `small${path}`, original })),
  };
}

describe("image cache", () => {
  it("loads each version and size once", async () => {
    const cache = createImageCache(1000, 3);
    const read = readers();
    await Promise.all([cache.load(read, image("a")), cache.load(read, image("a"))]);
    expect(await cache.load(read, image("a"))).toBe("data:image/png;base64,full/a");
    expect(read.image).toHaveBeenCalledTimes(1);
    await cache.load(read, image("a", 2));
    expect(read.image).toHaveBeenCalledTimes(2);
  });

  it("asks for a preview, or uses the full image when it is there already", async () => {
    const cache = createImageCache(1000, 3);
    const read = readers();
    expect(await cache.load(read, image("a"), 400)).toBe("data:image/png;base64,small/a");
    expect(await cache.load(read, image("a"))).toBe("data:image/png;base64,full/a");
    expect(await cache.load(read, image("a"), 400)).toBe("data:image/png;base64,full/a");
    expect(read.thumbnail).toHaveBeenCalledOnce();
  });

  it("does not load an image again when its preview was the original", async () => {
    const cache = createImageCache(1000, 3);
    const read = readers({ original: true });
    await cache.load(read, image("a"), 400);
    expect(await cache.load(read, image("a"))).toBe("data:image/png;base64,small/a");
    await cache.load(read, image("a"), 840);
    expect(read.image).not.toHaveBeenCalled();
    expect(read.thumbnail).toHaveBeenCalledOnce();
  });

  it("drops the least recently used image when space runs out", async () => {
    const cache = createImageCache(60, 3);
    const read = readers();
    for (const name of ["a", "b", "a", "c"]) await cache.load(read, image(name));
    expect(read.image).toHaveBeenCalledTimes(3);
    await cache.load(read, image("a"));
    expect(read.image).toHaveBeenCalledTimes(3);
    await cache.load(read, image("b"));
    expect(read.image).toHaveBeenCalledTimes(4);
  });

  it("tries again after a failure", async () => {
    const cache = createImageCache(1000, 3);
    const read = readers();
    read.image.mockRejectedValueOnce(new Error("gone"));
    await expect(cache.load(read, image("a"))).rejects.toThrow("gone");
    expect(await cache.load(read, image("a"))).toContain("full/a");
  });

  it("does not let previews hold up an image that was opened", async () => {
    const cache = createImageCache(1000, 1);
    const read = readers();
    read.thumbnail.mockReturnValue(new Promise(() => {}));
    void cache.load(read, image("a"), 400);
    void cache.load(read, image("b"), 400);
    expect(read.thumbnail).toHaveBeenCalledOnce();
    expect(await cache.load(read, image("b"))).toContain("full/b");
  });
});
