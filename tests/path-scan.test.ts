import { describe, expect, it } from "vitest";
import { collectStrings, findImagePaths } from "../server/path-scan";

describe("findImagePaths", () => {
  it("finds Windows, POSIX, home and relative paths in prose", () => {
    const text =
      "Saved C:\\work\\out\\chart.png and /tmp/render/frame-01.jpeg, plus ~/shots/a.webp and assets/logo.svg.";
    expect(findImagePaths(text)).toEqual([
      "C:\\work\\out\\chart.png",
      "/tmp/render/frame-01.jpeg",
      "~/shots/a.webp",
      "assets/logo.svg",
    ]);
  });

  it("keeps spaces in quoted paths and in a string that is nothing but a path", () => {
    expect(findImagePaths('wrote "C:/Users/Jane Doe/My Pictures/cat photo.png" to disk')).toContain(
      "C:/Users/Jane Doe/My Pictures/cat photo.png",
    );
    expect(findImagePaths("  /home/jane doe/cat photo.PNG  ")).toContain("/home/jane doe/cat photo.PNG");
    expect(findImagePaths(String.raw`C:\Users\Jane Doe\cat photo.png`)).toContain(
      String.raw`C:\Users\Jane Doe\cat photo.png`,
    );
  });

  it("reads paths out of Markdown and command lines", () => {
    expect(findImagePaths("![chart](out/chart.png)")).toEqual(["out/chart.png"]);
    expect(findImagePaths("magick in.bmp -resize 50% --output=out/small.gif")).toEqual(["in.bmp", "out/small.gif"]);
  });

  it("ignores URLs and network shares, however the slashes are mixed", () => {
    expect(findImagePaths("see https://example.com/img/hero.png")).toEqual([]);
    expect(findImagePaths("see \\\\fileserver\\share\\hero.png")).toEqual([]);
    expect(findImagePaths("see /\\fileserver\\share\\hero.png and \\/fileserver/share/hero.png")).toEqual([]);
    expect(findImagePaths("//fileserver/share/hero.png")).toEqual([]);
  });

  it("keeps a drive letter and drops a label in front of a path", () => {
    expect(findImagePaths("saved:out/a.png and file:C:\\work\\b.png")).toEqual(["out/a.png", "C:\\work\\b.png"]);
  });

  it("stays fast on a long string without delimiters", () => {
    const started = performance.now();
    expect(findImagePaths("a".repeat(199_000))).toEqual([]);
    expect(findImagePaths(`${"ab/".repeat(60_000)}x.png`)).toEqual([]);
    expect(performance.now() - started).toBeLessThan(500);
  });

  it("ignores other file types and look-alike extensions", () => {
    expect(findImagePaths("edited src/app.ts, notes.png.bak and image.pngx")).toEqual([]);
  });

  it("returns each path once", () => {
    expect(findImagePaths("a.png then a.png again")).toEqual(["a.png"]);
  });

  it("skips payload-sized strings", () => {
    expect(findImagePaths(`${"x".repeat(200_001)} a.png`)).toEqual([]);
  });
});

describe("collectStrings", () => {
  it("collects strings at any depth and ignores other values", () => {
    const item = { type: "tool_call", detail: { input: { file: "a.png", lines: 3 }, output: ["b.png", null] } };
    expect(collectStrings(item)).toEqual(["tool_call", "a.png", "b.png"]);
  });
});
