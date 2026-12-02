import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ImageFileError, describeImage, loadImage, resolveImagePath } from "../server/image-files";
import { MAX_IMAGE_BYTES } from "../shared/images";
import { type TempDir, createTempDir, pngHeader } from "./fixtures";

let dir: TempDir;
beforeAll(async () => {
  dir = await createTempDir();
});
afterAll(() => dir.remove());

describe("resolveImagePath", () => {
  it("resolves relative paths against the working directory", () => {
    expect(resolveImagePath("out/a.png", dir.path)).toBe(resolve(dir.path, "out/a.png"));
  });

  it("refuses a relative path when there is no working directory", () => {
    expect(() => resolveImagePath("out/a.png", null)).toThrow(ImageFileError);
  });

  it("refuses network shares and device paths in every spelling", () => {
    const shares = ["\\\\host\\share\\a.png", "//host/share/a.png", "/\\host\\share\\a.png", "\\\\?\\C:\\a.png"];
    for (const share of shares) {
      expect(() => resolveImagePath(share, dir.path), share).toThrow(/Network paths are not supported/);
    }
    expect(() => resolveImagePath("file://host/share/a.png", dir.path)).toThrow(ImageFileError);
  });

  it("expands the home directory, file URLs and wrapping quotes", () => {
    const absolute = join(dir.path, "a.png");
    expect(resolveImagePath("~/a.png", null)).toBe(join(homedir(), "a.png"));
    expect(resolveImagePath(pathToFileURL(absolute).href, null)).toBe(absolute);
    expect(resolveImagePath(`"${absolute}"`, null)).toBe(absolute);
  });
});

describe("describeImage", () => {
  it("describes a real image", async () => {
    const path = await dir.write("chart.png", pngHeader(640, 480), 1_700_000_000_000);
    expect(await describeImage("chart.png", dir.path)).toEqual({
      path,
      name: "chart.png",
      bytes: 24,
      modifiedAt: 1_700_000_000_000,
      width: 640,
      height: 480,
    });
  });

  it("refuses missing files, directories and other file types", async () => {
    await dir.write("notes.txt", "hello");
    await expect(describeImage("missing.png", dir.path)).rejects.toThrow(ImageFileError);
    await expect(describeImage(dir.path, null)).rejects.toThrow(ImageFileError);
    await expect(describeImage("notes.txt", dir.path)).rejects.toThrow(/Not a supported image type/);
  });

  it("refuses a file that is not what its extension says", async () => {
    await dir.write("secrets.png", "API_TOKEN=abc123");
    await expect(describeImage("secrets.png", dir.path)).rejects.toThrow(/does not contain PNG image data/);
  });

  it("refuses files over the size limit", async () => {
    const oversized = Buffer.concat([pngHeader(1, 1), Buffer.alloc(MAX_IMAGE_BYTES)]);
    await dir.write("huge.png", oversized);
    await expect(describeImage("huge.png", dir.path)).rejects.toThrow(/up to 20\.0 MB/);
  });
});

describe("loadImage", () => {
  it("refuses a relative path and a file that is not an image", async () => {
    await dir.write("fake.jpg", "not a jpeg");
    await expect(loadImage("pixel.png")).rejects.toThrow(ImageFileError);
    await expect(loadImage(join(dir.path, "fake.jpg"))).rejects.toThrow(/does not contain JPG image data/);
  });

  it("returns the file as base64 with its MIME type", async () => {
    const path = await dir.write("pixel.png", pngHeader(1, 1));
    const loaded = await loadImage(path);
    expect(loaded.mimeType).toBe("image/png");
    expect(Buffer.from(loaded.base64, "base64")).toEqual(pngHeader(1, 1));
    expect(loaded.image.path).toBe(path);
  });
});
