import { describe, expect, it, vi } from "vitest";
import { createViewerStore } from "../server/viewer-store";
import type { ImageRef } from "../shared/images";

function image(name: string): ImageRef {
  return { path: `/img/${name}`, name, bytes: 1, modifiedAt: 1, width: 1, height: 1 };
}

describe("viewer store", () => {
  it("starts empty", () => {
    expect(createViewerStore().get("ws")).toEqual({ currentPath: null, images: [], revision: 0 });
  });

  it("puts the newest image first and makes it current", () => {
    const store = createViewerStore();
    store.show("ws", image("a.png"));
    const state = store.show("ws", image("b.png"));
    expect(state.currentPath).toBe("/img/b.png");
    expect(state.images.map((entry) => entry.name)).toEqual(["b.png", "a.png"]);
  });

  it("moves an image shown again to the front instead of listing it twice", () => {
    const store = createViewerStore();
    store.show("ws", image("a.png"));
    store.show("ws", image("b.png"));
    const state = store.show("ws", image("a.png"));
    expect(state.images.map((entry) => entry.name)).toEqual(["a.png", "b.png"]);
  });

  it("counts every image shown, so showing the current one again is still a change", () => {
    const store = createViewerStore();
    const first = store.show("ws", image("a.png"));
    const again = store.show("ws", image("a.png"));
    expect([first.revision, again.revision]).toEqual([1, 2]);
  });

  it("keeps a bounded history", () => {
    const store = createViewerStore();
    for (let index = 0; index < 40; index += 1) store.show("ws", image(`${index}.png`));
    expect(store.get("ws").images).toHaveLength(30);
    expect(store.get("ws").images[0].name).toBe("39.png");
  });

  it("keeps workspaces apart and never changes a state it handed out", () => {
    const store = createViewerStore();
    const before = store.show("one", image("a.png"));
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
