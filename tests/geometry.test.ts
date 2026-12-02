import { describe, expect, it } from "vitest";
import { clampOffset, fitScale, thumbnailSize } from "../client/geometry";

describe("fitScale", () => {
  it("shrinks a large image to fit and never enlarges a small one", () => {
    expect(fitScale({ width: 2000, height: 1000 }, { width: 500, height: 500 })).toBe(0.25);
    expect(fitScale({ width: 100, height: 100 }, { width: 500, height: 500 })).toBe(1);
  });

  it("copes with an image whose size is not known yet", () => {
    expect(fitScale({ width: 0, height: 0 }, { width: 500, height: 500 })).toBe(1);
  });
});

describe("clampOffset", () => {
  const container = { width: 400, height: 400 };

  it("pins an image that fits to the centre", () => {
    expect(clampOffset({ x: 50, y: -50 }, { width: 200, height: 200 }, container, 1)).toEqual({ x: 0, y: 0 });
  });

  it("lets a zoomed image move by its overflow and no further", () => {
    const image = { width: 400, height: 400 };
    expect(clampOffset({ x: 150, y: -999 }, image, container, 2)).toEqual({ x: 150, y: -200 });
  });
});

describe("thumbnailSize", () => {
  it("fits a lone image into the chat box, keeping its proportions", () => {
    expect(thumbnailSize({ width: 1080, height: 1350 }, true)).toEqual({ width: 256, height: 320 });
    expect(thumbnailSize({ width: 1600, height: 400 }, true)).toEqual({ width: 420, height: 105 });
  });

  it("does not enlarge a small lone image", () => {
    expect(thumbnailSize({ width: 64, height: 32 }, true)).toEqual({ width: 64, height: 32 });
  });

  it("gives tiles one height and a bounded width", () => {
    expect(thumbnailSize({ width: 1000, height: 1000 }, false)).toEqual({ width: 148, height: 148 });
    expect(thumbnailSize({ width: 100, height: 1000 }, false)).toEqual({ width: 96, height: 148 });
    expect(thumbnailSize({ width: 4000, height: 400 }, false)).toEqual({ width: 264, height: 148 });
  });

  it("falls back to 4:3 when the size is unknown", () => {
    expect(thumbnailSize({ width: null, height: null }, true)).toEqual({ width: 420, height: 315 });
  });
});
