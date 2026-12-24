import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loadThumbnail } from "../server/image-files";
import { shrinkPng } from "../server/png-thumbnail";
import { type TempDir, createTempDir, pngHeader } from "./fixtures";
import { type PngOptions, decodeThumbnail, encodePng } from "./png";

async function shrink(options: PngOptions, maxEdge: number) {
  const small = await shrinkPng(encodePng(options), maxEdge);
  if (!small) throw new Error("not shrunk");
  return decodeThumbnail(small);
}

describe("shrinkPng", () => {
  it("does not reserve memory for rows no real image has", async () => {
    const alloc = vi.spyOn(Buffer, "alloc");
    const wide = encodePng({ width: 100_000_000, height: 1, depth: 16, colourType: 6, rows: [[0]] });
    alloc.mockClear();
    expect(await shrinkPng(wide, 400)).toBeNull();
    expect(Math.max(0, ...alloc.mock.calls.map(([size]) => size))).toBeLessThan(1_000_000);
    alloc.mockRestore();
  });

  it("averages the pixels that fall together", async () => {
    const rows = [
      [0, 0, 0, 0, 100, 100, 100, 10, 20, 30, 10, 20, 30],
      [0, 100, 100, 100, 200, 200, 200, 10, 20, 30, 10, 20, 30],
    ];
    expect(await shrink({ width: 4, height: 2, depth: 8, colourType: 2, rows }, 2)).toEqual({
      width: 2,
      height: 1,
      pixels: [
        [100, 100, 100],
        [10, 20, 30],
      ],
    });
  });

  it("undoes every row filter", async () => {
    // Each row is the grey values 10 20 30 40, written with another filter.
    const rows = [
      [0, 10, 20, 30, 40],
      [1, 10, 10, 10, 10],
      [2, 0, 0, 0, 0],
      [3, 5, 5, 5, 5],
      [4, 0, 0, 0, 0],
      [0, 10, 20, 30, 40],
      [0, 10, 20, 30, 40],
      [0, 10, 20, 30, 40],
    ];
    const { width, height, pixels } = await shrink({ width: 4, height: 8, depth: 8, colourType: 0, rows }, 4);
    expect([width, height]).toEqual([2, 4]);
    expect(pixels).toEqual([0, 1, 2, 3].flatMap(() => [[15, 15, 15], [35, 35, 35]]));
  });

  it("does not let transparent pixels tint their neighbours", async () => {
    const rows = [[0, 255, 0, 0, 255, 0, 255, 0, 0]];
    expect((await shrink({ width: 2, height: 1, depth: 8, colourType: 6, rows }, 1)).pixels).toEqual([[255, 0, 0, 128]]);
  });

  it("reads palettes with transparency, small bit depths and 16 bit samples", async () => {
    const palette = [
      { type: "PLTE", data: Buffer.from([255, 0, 0, 0, 255, 0]) },
      { type: "tRNS", data: Buffer.from([0]) },
    ];
    const indexed = { width: 4, height: 1, depth: 1, colourType: 3, rows: [[0, 0b01010000]], extra: palette };
    expect((await shrink(indexed, 2)).pixels).toEqual([[0, 255, 0, 128], [0, 255, 0, 128]]);
    const twoBit = { width: 4, height: 1, depth: 2, colourType: 0, rows: [[0, 0b00000101]] };
    expect((await shrink(twoBit, 2)).pixels).toEqual([[0, 0, 0], [85, 85, 85]]);
    const deep = { width: 2, height: 1, depth: 16, colourType: 0, rows: [[0, 100, 7, 200, 9]] };
    expect((await shrink(deep, 1)).pixels).toEqual([[150, 150, 150]]);
  });

  it("leaves alone what is small enough, damaged or unusual", async () => {
    const good = { width: 2, height: 1, depth: 8, colourType: 0, rows: [[0, 1, 2]] };
    expect(await shrinkPng(encodePng(good), 2)).toBeNull();
    expect(await shrinkPng(encodePng({ ...good, interlace: 1 }), 1)).toBeNull();
    expect(await shrinkPng(encodePng({ ...good, rows: [[9, 1, 2]] }), 1)).toBeNull();
    expect(await shrinkPng(encodePng({ ...good, height: 2 }), 1)).toBeNull();
    expect(await shrinkPng(encodePng({ ...good, width: 60_000, height: 60_000 }), 1)).toBeNull();
    // Few pixels, but rows of hundreds of megabytes.
    expect(await shrinkPng(encodePng({ ...good, width: 40_000_000, height: 1 }), 1)).toBeNull();
    expect(await shrinkPng(encodePng(good).subarray(0, 50), 1)).toBeNull();
    expect(await shrinkPng(pngHeader(500, 500), 1)).toBeNull();
    expect(await shrinkPng(Buffer.from("GIF89a"), 1)).toBeNull();
  });
});

/** A square image that does not compress, so that its file size follows from its edge. */
function noise(edge: number): Buffer {
  const rows = Array.from({ length: edge }, () => [0, ...randomBytes(edge * 3)]);
  return encodePng({ width: edge, height: edge, depth: 8, colourType: 2, rows });
}

describe("loadThumbnail", () => {
  let dir: TempDir;
  beforeAll(async () => {
    dir = await createTempDir();
  });
  afterAll(() => dir.remove());

  it("sends a large PNG scaled down", async () => {
    const png = noise(500);
    const { mimeType, base64, original } = await loadThumbnail(await dir.write("large.png", png), 100);
    expect(mimeType).toBe("image/png");
    expect(original).toBe(false);
    const small = Buffer.from(base64, "base64");
    expect(small.length).toBeLessThan(png.length / 4);
    expect(decodeThumbnail(small)).toMatchObject({ width: 100, height: 100 });
  });

  it("sends the original when shrinking is not possible or not worth it", async () => {
    const damaged = Buffer.concat([pngHeader(500, 500), Buffer.alloc(600_000)]);
    const file = await dir.write("damaged.png", damaged);
    expect((await loadThumbnail(file, 100)).base64).toBe(damaged.toString("base64"));
    const medium = await loadThumbnail(await dir.write("medium.png", noise(300)), 100);
    expect(medium.original).toBe(true);
    const gif = Buffer.concat([Buffer.from("GIF89a"), Buffer.alloc(20)]);
    expect(await loadThumbnail(await dir.write("a.gif", gif), 100)).toEqual({
      mimeType: "image/gif",
      base64: gif.toString("base64"),
      original: true,
    });
  });

  it("refuses what is not an image", async () => {
    await expect(loadThumbnail(await dir.write("fake.png", "secret"), 100)).rejects.toThrow("does not contain PNG");
  });
});
