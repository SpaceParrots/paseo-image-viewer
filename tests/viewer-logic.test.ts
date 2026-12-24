import { describe, expect, it } from "vitest";
import { compareCandidates, versionLabel } from "../client/compare-candidates";
import { arrangeGallery, oncePerFile } from "../client/gallery-view";
import { coveredPart, focusInPane, gridColumns, swipeDirection, toImagePoint, zoomAround } from "../client/geometry";
import { type Pin, pinsAsText, recallPins, rememberPins, withPin } from "../client/pins";
import { createQueue } from "../client/queue";
import type { ImageRef } from "../shared/images";

function image(name: string, extra: Partial<ImageRef> = {}): ImageRef {
  return { path: `/img/${name}`, name, bytes: 1, modifiedAt: 1, width: 1, height: 1, ...extra };
}
const entry = (agentId: string, ref: ImageRef) => ({ agentId, image: ref });

describe("gallery view", () => {
  const entries = [
    entry("chat", image("img10.png", { bytes: 5, modifiedAt: 2 })),
    entry("chat", image("img2.png", { bytes: 9, modifiedAt: 1 })),
    entry("chat", image("Logo dark.svg", { bytes: 1, modifiedAt: 3 })),
  ];
  const names = (query: string, sort: Parameters<typeof arrangeGallery>[1]["sort"]) =>
    arrangeGallery(entries, { query, sort }).map(({ image }) => image.name);

  it("sorts without touching the gallery's own order", () => {
    expect(names("", "newest")).toEqual(["Logo dark.svg", "img10.png", "img2.png"]);
    expect(names("", "name")).toEqual(["img2.png", "img10.png", "Logo dark.svg"]);
    expect(names("", "largest")).toEqual(["img2.png", "img10.png", "Logo dark.svg"]);
    expect(names("", "gallery")).toEqual(["img10.png", "img2.png", "Logo dark.svg"]);
  });

  it("finds images by every word of the search", () => {
    expect(names("DARK logo", "gallery")).toEqual(["Logo dark.svg"]);
    expect(names("logo light", "gallery")).toEqual([]);
  });

  it("shows a file of several sessions once, as the current session's", () => {
    const shared = image("a.png");
    const all = [entry("other", shared), entry("chat", shared), entry("third", shared)];
    expect(oncePerFile(all, "chat")).toEqual([entry("chat", shared)]);
    expect(oncePerFile(all, null)).toEqual([entry("other", shared)]);
  });
});

describe("pins", () => {
  const pin = (id: number, x: number, y: number, note = ""): Pin => ({ id, at: { x, y }, note });

  it("become numbered pixel positions with their notes", () => {
    const pins = [pin(1, 0.5, 0.25, " Make this\nbigger "), pin(4, 0, 1)];
    expect(pinsAsText("/img/a.png", { width: 800, height: 400 }, pins)).toBe(
      "Feedback on /img/a.png (800 × 400 px, measured from the top left):\n1. At x 400, y 100: Make this bigger\n2. At x 0, y 400\n",
    );
  });

  it("use percentages when there is no pixel size", () => {
    expect(pinsAsText("/a.svg", null, [pin(1, 0.5, 0.251, "x")])).toBe(
      "Feedback on /a.svg:\n1. At 50% from the left, 25% from the top: x\n",
    );
  });

  it("get an ID of their own, also after one was removed", () => {
    expect(withPin([pin(3, 0, 0)], { x: 1, y: 1 }).map(({ id }) => id)).toEqual([3, 4]);
  });

  it("are remembered per version of the image", () => {
    const pins = [pin(1, 0, 0, "note")];
    rememberPins(image("a.png"), pins);
    expect(recallPins(image("a.png"))).toEqual(pins);
    expect(recallPins(image("a.png", { modifiedAt: 2 }))).toEqual([]);
    rememberPins(image("a.png"), []);
    expect(recallPins(image("a.png"))).toEqual([]);
  });
});

describe("compare candidates", () => {
  it("start with earlier versions, then the image before this one", () => {
    const row = ["a.png", "b.png", "c.png", "d.png"].map((name) => image(name));
    const old = { ...image("c.png"), path: "/versions/1.png" };
    const labels = compareCandidates(row[2], [old], row).map((candidate) => candidate.label);
    expect(labels.slice(1)).toEqual(["b.png", "a.png", "d.png"]);
    expect(labels[0]).toMatch(/^Version of /);
  });

  it("are all other images when this one is not among them", () => {
    expect(compareCandidates(image("x.png"), [], [image("a.png")])).toHaveLength(1);
    expect(compareCandidates(image("a.png"), [], [image("a.png")])).toEqual([]);
  });

  it("name the day of old versions", () => {
    const month = new Intl.DateTimeFormat(undefined, { month: "short" }).format(new Date(2026, 5, 15));
    const now = new Date(2026, 5, 15, 9, 30).getTime();
    expect(versionLabel(now - 1000, now)).not.toContain(month);
    expect(versionLabel(now - 3 * 24 * 3600 * 1000, now)).toContain(month);
  });
});

describe("gestures", () => {
  it("zoom around the fingers", () => {
    expect(zoomAround({ x: 0, y: 0 }, { x: 100, y: -50 }, 2)).toEqual({ x: -100, y: 50 });
    expect(zoomAround({ x: 10, y: 10 }, { x: 10, y: 10 }, 3)).toEqual({ x: 10, y: 10 });
  });

  it("start from the middle of the pane the fingers are in", () => {
    expect(focusInPane({ x: -80, y: 5 }, 200)).toEqual({ x: -80, y: 5 });
    expect(focusInPane({ x: 120, y: 5 }, 200)).toEqual({ x: -80, y: 5 });
  });

  it("swipe left for the next image, right for the previous", () => {
    expect(swipeDirection(-80, 10)).toBe(1);
    expect(swipeDirection(80, -10)).toBe(-1);
    expect(swipeDirection(-30, 0)).toBe(0);
    expect(swipeDirection(80, 70)).toBe(0);
  });

  it("find the image pixel under a point", () => {
    const picture = { width: 200, height: 100 };
    const view = { width: 400, height: 400 };
    expect(toImagePoint({ x: 200, y: 200 }, picture, view, 2, { x: 0, y: 0 })).toEqual({ x: 100, y: 50 });
    expect(toImagePoint({ x: 220, y: 200 }, picture, view, 2, { x: 20, y: 0 })).toEqual({ x: 100, y: 50 });
    expect(toImagePoint({ x: 200, y: 10 }, picture, view, 2, { x: 0, y: 0 })).toBeNull();
  });
});

describe("layout", () => {
  it("knows which part of a box a fitted image covers", () => {
    expect(coveredPart({ width: 200, height: 100 }, { width: 100, height: 100 })).toEqual({ width: 1, height: 0.5 });
    expect(coveredPart({ width: 100, height: 200 }, { width: 100, height: 100 })).toEqual({ width: 0.5, height: 1 });
    expect(coveredPart({ width: null, height: null }, { width: 1, height: 1 })).toEqual({ width: 1, height: 1 });
  });

  it("fills the width with columns", () => {
    expect(gridColumns(316, 100, 8)).toEqual({ columns: 3, width: 100 });
    expect(gridColumns(50, 100, 8)).toEqual({ columns: 1, width: 50 });
  });
});

describe("createQueue", () => {
  it("runs a few jobs at a time, in order, and goes on after a failure", async () => {
    const enqueue = createQueue(2);
    const started: number[] = [];
    let running = 0;
    let most = 0;
    const jobs = [0, 1, 2, 3, 4].map((id) =>
      enqueue(async () => {
        started.push(id);
        most = Math.max(most, (running += 1));
        await Promise.resolve();
        running -= 1;
        if (id === 1) throw new Error("no");
        return id;
      }),
    );
    const results = await Promise.allSettled(jobs);
    expect(results.map((result) => result.status)).toEqual(["fulfilled", "rejected", "fulfilled", "fulfilled", "fulfilled"]);
    expect(started).toEqual([0, 1, 2, 3, 4]);
    expect(most).toBe(2);
  });
});
