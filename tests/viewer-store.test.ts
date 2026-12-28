import { describe, expect, it, vi } from "vitest";
import { GALLERY_LIMIT, type ViewerStore, createViewerStore, workspaceSession } from "../server/viewer-store";
import type { ImageRef } from "../shared/images";

function image(name: string): ImageRef {
  return { path: `/img/${name}`, name, bytes: 1, modifiedAt: 1, width: 1, height: 1 };
}

const chat = { agentId: "chat", workspaceId: "ws" };
const other = { agentId: "other", workspaceId: "ws" };
const elsewhere = { agentId: "elsewhere", workspaceId: "ws2" };

function names(store: ViewerStore, workspaceId = "ws"): string[] {
  return store.get(workspaceId).images.map((entry) => entry.name);
}

describe("a session's gallery", () => {
  it("starts empty", () => {
    expect(createViewerStore().get("ws")).toEqual({
      agentId: null,
      sessions: [],
      currentPath: null,
      images: [],
      revision: 0,
    });
  });

  it("lists images oldest first and opens on the one shown last", () => {
    const store = createViewerStore();
    store.show(chat, image("a.png"));
    store.show(chat, image("b.png"));
    expect(store.get("ws").currentPath).toBe("/img/b.png");
    expect(names(store)).toEqual(["a.png", "b.png"]);
  });

  it("keeps one entry per path, refreshed where it stands", () => {
    const store = createViewerStore();
    store.show(chat, image("a.png"));
    store.show(chat, image("b.png"));
    store.show(chat, { ...image("a.png"), bytes: 99 });
    expect(names(store)).toEqual(["a.png", "b.png"]);
    expect(store.get("ws").images[0].bytes).toBe(99);
    expect(store.get("ws").currentPath).toBe("/img/a.png");
  });

  it("adds images quietly: the panel stays on what it shows", () => {
    const store = createViewerStore();
    store.show(chat, image("a.png"));
    store.add(chat, image("b.png"));
    expect(names(store)).toEqual(["a.png", "b.png"]);
    expect(store.get("ws")).toMatchObject({ currentPath: "/img/a.png", revision: 1 });
  });

  it("counts every image shown, so showing the current one again is still a change", () => {
    const store = createViewerStore();
    store.show(chat, image("a.png"));
    store.show(chat, image("a.png"));
    expect(store.get("ws").revision).toBe(2);
  });

  it("drops the oldest images beyond the limit", () => {
    const store = createViewerStore();
    for (let index = 0; index < GALLERY_LIMIT + 5; index += 1) store.add(chat, image(`${index}.png`));
    expect(store.get("ws").images).toHaveLength(GALLERY_LIMIT);
    expect(store.get("ws").images[0].name).toBe("5.png");
  });

  it("removes an image and hands the view to its neighbour", () => {
    const store = createViewerStore();
    for (const name of ["a.png", "b.png", "c.png"]) store.show(chat, image(name));
    store.remove("chat", "/img/c.png");
    expect(store.get("ws").currentPath).toBe("/img/b.png");
    store.show(chat, image("a.png"));
    store.remove("chat", "/img/a.png");
    expect(store.get("ws").currentPath).toBe("/img/b.png");
    store.remove("chat", "/img/b.png");
    expect(store.get("ws")).toMatchObject({ currentPath: null, images: [], sessions: [] });
  });

  it("does not notify when asked to remove an image it does not list", () => {
    const store = createViewerStore();
    store.show(chat, image("a.png"));
    const listener = vi.fn();
    store.onChange(listener);
    store.remove("chat", "/img/missing.png");
    store.remove("unknown", "/img/a.png");
    expect(listener).not.toHaveBeenCalled();
  });

  it("never changes a state it handed out", () => {
    const store = createViewerStore();
    store.show(chat, image("a.png"));
    const before = store.get("ws");
    store.show(chat, image("b.png"));
    expect(before.images).toHaveLength(1);
  });
});

describe("sessions of a workspace", () => {
  it("keeps the images of each session apart", () => {
    const store = createViewerStore();
    store.show(chat, image("a.png"));
    store.show(other, image("b.png"));
    store.show(elsewhere, image("c.png"));
    expect(names(store)).toEqual(["b.png"]);
    expect(store.get("ws").sessions).toEqual([
      { agentId: "chat", count: 1 },
      { agentId: "other", count: 1 },
    ]);
    expect(names(store, "ws2")).toEqual(["c.png"]);
  });

  it("turns the panel to the session that shows an image, not to one that only adds", () => {
    const store = createViewerStore();
    store.show(chat, image("a.png"));
    store.add(other, image("b.png"));
    expect(store.get("ws").agentId).toBe("chat");
    store.show(other, image("b.png"));
    expect(store.get("ws").agentId).toBe("other");
  });

  it("follows the session in focus, even while it has no images", () => {
    const store = createViewerStore();
    store.show(chat, image("a.png"));
    const listener = vi.fn();
    store.subscribe("ws", listener);
    store.focus(other);
    store.focus(other);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.get("ws")).toMatchObject({ agentId: "other", images: [], sessions: [{ agentId: "chat", count: 1 }] });
    store.focus(chat);
    expect(names(store)).toEqual(["a.png"]);
  });

  it("shows the newest gallery while no session is in focus", () => {
    const store = createViewerStore();
    store.add(chat, image("a.png"));
    store.add(other, image("b.png"));
    expect(store.get("ws").agentId).toBe("other");
  });

  it("forgets the gallery of an archived chat", () => {
    const store = createViewerStore();
    store.show(chat, image("a.png"));
    store.show(other, image("b.png"));
    store.forget("other");
    expect(store.get("ws")).toMatchObject({ agentId: "chat", sessions: [{ agentId: "chat", count: 1 }] });
    expect(store.snapshot()).toEqual({ chat: { workspaceId: "ws", paths: ["/img/a.png"] } });
  });

  it("returns to a gallery when the empty chat in focus is archived", () => {
    const store = createViewerStore();
    store.show(chat, image("a.png"));
    store.focus(other);
    store.forget("other");
    expect(store.get("ws").agentId).toBe("chat");
  });

  it("has a session for images opened without a chat", () => {
    const store = createViewerStore();
    store.show(workspaceSession("ws"), image("a.png"));
    expect(store.get("ws")).toMatchObject({ agentId: "workspace:ws", currentPath: "/img/a.png" });
  });
});

describe("files and restarts", () => {
  it("follows renamed and deleted files in every gallery", () => {
    const store = createViewerStore();
    store.show(chat, image("a.png"));
    store.show(elsewhere, image("a.png"));
    store.add(elsewhere, image("b.png"));
    store.renameFile("/img/a.png", image("z.png"));
    expect(names(store)).toEqual(["z.png"]);
    expect(store.get("ws2")).toMatchObject({ currentPath: "/img/z.png" });
    store.removeFile("/img/z.png");
    expect(names(store)).toEqual([]);
    expect(names(store, "ws2")).toEqual(["b.png"]);
  });

  it("keeps one entry when a file is renamed onto a path that is already listed", () => {
    const store = createViewerStore();
    store.add(chat, image("a.png"));
    store.add(chat, image("b.png"));
    store.renameFile("/img/a.png", image("b.png"));
    expect(names(store)).toEqual(["b.png"]);
  });

  it("restores a saved gallery and opens on its newest image", () => {
    const store = createViewerStore();
    store.restore(chat, [image("a.png"), image("b.png")]);
    expect(names(store)).toEqual(["a.png", "b.png"]);
    expect(store.get("ws")).toMatchObject({ currentPath: "/img/b.png", revision: 0 });
  });

  it("puts restored images in front of the ones that arrived during the restore", () => {
    const store = createViewerStore();
    store.show(chat, image("new.png"));
    store.restore(chat, [image("a.png"), image("new.png"), image("b.png")]);
    expect(names(store)).toEqual(["a.png", "b.png", "new.png"]);
    expect(store.get("ws").currentPath).toBe("/img/new.png");
  });

  it("snapshots every gallery that has images", () => {
    const store = createViewerStore();
    store.show(chat, image("a.png"));
    store.show(other, image("b.png"));
    store.remove("other", "/img/b.png");
    expect(store.snapshot()).toEqual({ chat: { workspaceId: "ws", paths: ["/img/a.png"] } });
  });
});

describe("listeners", () => {
  it("notifies subscribers of their workspace until they unsubscribe", () => {
    const store = createViewerStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe("ws", listener);
    store.show(elsewhere, image("other.png"));
    store.show(chat, image("a.png"));
    unsubscribe();
    store.show(chat, image("b.png"));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ agentId: "chat", currentPath: "/img/a.png" }));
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

describe("the workspace as a whole", () => {
  it("lists the images of all its sessions with where they are from", () => {
    const store = createViewerStore();
    store.add(chat, image("a.png"));
    store.add(other, image("a.png"));
    store.add(elsewhere, image("c.png"));
    expect(store.workspaceImages("ws").map((entry) => [entry.agentId, entry.image.name])).toEqual([
      ["chat", "a.png"],
      ["other", "a.png"],
    ]);
    expect(store.allImages()).toHaveLength(3);
  });

  it("turns to an image of another session", () => {
    const store = createViewerStore();
    store.show(chat, image("a.png"));
    store.add(other, image("b.png"));
    store.add(other, image("c.png"));
    const listener = vi.fn();
    store.subscribe("ws", listener);
    store.focus(other, "/img/b.png");
    expect(store.get("ws")).toMatchObject({ agentId: "other", currentPath: "/img/b.png", revision: 1 });
    expect(listener).toHaveBeenCalledOnce();
  });

  it("only turns to the session when the image is not listed", () => {
    const store = createViewerStore();
    store.add(other, image("b.png"));
    store.focus(chat);
    store.focus(other, "/img/gone.png");
    expect(store.get("ws")).toMatchObject({ agentId: "other", currentPath: "/img/b.png", revision: 0 });
  });
});
