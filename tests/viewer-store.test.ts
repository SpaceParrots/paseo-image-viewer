import { describe, expect, it, vi } from "vitest";
import { GALLERY_LIMIT, type ViewerStore, createViewerStore } from "../server/viewer-store";
import type { ImageRef } from "../shared/images";

function image(name: string): ImageRef {
  return { path: `/img/${name}`, name, bytes: 1, modifiedAt: 1, width: 1, height: 1 };
}

function names(store: ViewerStore, workspaceId = "ws"): string[] {
  return store.get(workspaceId).images.map((entry) => entry.name);
}

describe("viewer store", () => {
  it("starts empty", () => {
    expect(createViewerStore().get("ws")).toEqual({ currentPath: null, images: [], revision: 0 });
  });

  it("lists images oldest first and opens on the one shown last", () => {
    const store = createViewerStore();
    store.show("ws", image("a.png"));
    store.show("ws", image("b.png"));
    expect(store.get("ws").currentPath).toBe("/img/b.png");
    expect(names(store)).toEqual(["a.png", "b.png"]);
  });

  it("keeps one entry per path, refreshed where it stands", () => {
    const store = createViewerStore();
    store.show("ws", image("a.png"));
    store.show("ws", image("b.png"));
    store.show("ws", { ...image("a.png"), bytes: 99 });
    expect(names(store)).toEqual(["a.png", "b.png"]);
    expect(store.get("ws").images[0].bytes).toBe(99);
    expect(store.get("ws").currentPath).toBe("/img/a.png");
  });

  it("adds images quietly: the panel stays on what it shows", () => {
    const store = createViewerStore();
    store.show("ws", image("a.png"));
    store.add("ws", image("b.png"));
    expect(names(store)).toEqual(["a.png", "b.png"]);
    expect(store.get("ws")).toMatchObject({ currentPath: "/img/a.png", revision: 1 });
  });

  it("opens on the first image that is added to an empty gallery", () => {
    const store = createViewerStore();
    store.add("ws", image("a.png"));
    expect(store.get("ws")).toMatchObject({ currentPath: "/img/a.png", revision: 0 });
  });

  it("counts every image shown, so showing the current one again is still a change", () => {
    const store = createViewerStore();
    store.show("ws", image("a.png"));
    store.show("ws", image("a.png"));
    expect(store.get("ws").revision).toBe(2);
  });

  it("drops the oldest images beyond the limit", () => {
    const store = createViewerStore();
    for (let index = 0; index < GALLERY_LIMIT + 5; index += 1) store.add("ws", image(`${index}.png`));
    expect(store.get("ws").images).toHaveLength(GALLERY_LIMIT);
    expect(store.get("ws").images[0].name).toBe("5.png");
  });

  it("removes an image and hands the view to its neighbour", () => {
    const store = createViewerStore();
    for (const name of ["a.png", "b.png", "c.png"]) store.show("ws", image(name));
    store.remove("ws", "/img/c.png");
    expect(store.get("ws").currentPath).toBe("/img/b.png");
    store.show("ws", image("a.png"));
    store.remove("ws", "/img/a.png");
    expect(store.get("ws").currentPath).toBe("/img/b.png");
    store.remove("ws", "/img/b.png");
    expect(store.get("ws")).toMatchObject({ currentPath: null, images: [] });
  });

  it("does not notify when asked to remove an image it does not list", () => {
    const store = createViewerStore();
    store.show("ws", image("a.png"));
    const listener = vi.fn();
    store.onChange(listener);
    store.remove("ws", "/img/missing.png");
    expect(listener).not.toHaveBeenCalled();
  });

  it("follows renamed and deleted files in every gallery", () => {
    const store = createViewerStore();
    store.show("one", image("a.png"));
    store.show("two", image("a.png"));
    store.add("two", image("b.png"));
    store.renameFile("/img/a.png", image("z.png"));
    expect(names(store, "one")).toEqual(["z.png"]);
    expect(store.get("two")).toMatchObject({ currentPath: "/img/z.png" });
    store.removeFile("/img/z.png");
    expect(names(store, "one")).toEqual([]);
    expect(names(store, "two")).toEqual(["b.png"]);
  });

  it("restores a saved gallery and opens on its newest image", () => {
    const store = createViewerStore();
    store.restore("ws", [image("a.png"), image("b.png")]);
    expect(names(store)).toEqual(["a.png", "b.png"]);
    expect(store.get("ws")).toMatchObject({ currentPath: "/img/b.png", revision: 0 });
  });

  it("puts restored images in front of the ones that arrived during the restore", () => {
    const store = createViewerStore();
    store.show("ws", image("new.png"));
    store.restore("ws", [image("a.png"), image("new.png"), image("b.png")]);
    expect(names(store)).toEqual(["a.png", "b.png", "new.png"]);
    expect(store.get("ws").currentPath).toBe("/img/new.png");
  });

  it("keeps one entry when a file is renamed onto a path that is already listed", () => {
    const store = createViewerStore();
    store.add("ws", image("a.png"));
    store.add("ws", image("b.png"));
    store.renameFile("/img/a.png", image("b.png"));
    expect(names(store)).toEqual(["b.png"]);
  });

  it("snapshots the paths of every gallery that has images", () => {
    const store = createViewerStore();
    store.show("one", image("a.png"));
    store.show("two", image("b.png"));
    store.remove("two", "/img/b.png");
    expect(store.snapshot()).toEqual({ one: ["/img/a.png"] });
  });

  it("keeps workspaces apart and never changes a state it handed out", () => {
    const store = createViewerStore();
    store.show("one", image("a.png"));
    const before = store.get("one");
    store.show("one", image("b.png"));
    expect(before.images).toHaveLength(1);
    expect(store.get("two").images).toEqual([]);
  });

  it("notifies subscribers of their workspace until they unsubscribe", () => {
    const store = createViewerStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe("one", listener);
    store.show("two", image("other.png"));
    store.show("one", image("a.png"));
    unsubscribe();
    store.show("one", image("b.png"));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ currentPath: "/img/a.png" }));
  });

  it("delivers panel requests to every listener", () => {
    const store = createViewerStore();
    const first = vi.fn();
    const second = vi.fn();
    store.onPanelRequest(first);
    const removeSecond = store.onPanelRequest(second);
    store.requestPanel({ workspaceId: "ws", agentId: "agent" });
    removeSecond();
    store.requestPanel({ workspaceId: "ws", agentId: null });
    expect(first).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenCalledTimes(1);
  });
});
