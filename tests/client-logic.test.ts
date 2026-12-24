import { describe, expect, it } from "vitest";
import { placeInWindow } from "../client/geometry";
import { type ImageMenuActions, imageMenuEntries, revealLabel } from "../client/menu-entries";
import { relativePath } from "../client/paths";

const noop = () => {};
const required: ImageMenuActions = { copyPath: noop, reveal: noop, rename: noop, duplicate: noop, delete: noop };
const ids = (actions: ImageMenuActions) =>
  imageMenuEntries(actions, "win32").map((entry) => (entry.kind === "separator" ? "-" : entry.id));

describe("imageMenuEntries", () => {
  it("lists everything in the order of Paseo's Files menu", () => {
    const all: ImageMenuActions = {
      ...required,
      openToSide: noop,
      copyImage: noop,
      copyRelativePath: noop,
      download: noop,
      addToChat: noop,
      removeFromGallery: noop,
    };
    expect(ids(all)).toEqual([
      "open-to-side",
      "-",
      "copy-image",
      "copy-path",
      "copy-relative-path",
      "reveal",
      "download",
      "add-to-chat",
      "-",
      "rename",
      "duplicate",
      "-",
      "remove-from-gallery",
      "delete",
    ]);
  });

  it("leaves out what does not apply, without stray separators", () => {
    expect(ids(required)).toEqual(["copy-path", "reveal", "-", "rename", "duplicate", "-", "delete"]);
  });

  it("names the file manager of the daemon machine", () => {
    expect(revealLabel("win32")).toBe("Reveal in Explorer");
    expect(revealLabel("darwin")).toBe("Reveal in Finder");
    expect(revealLabel("linux")).toBe("Open containing folder");
    expect(revealLabel(null)).toBe("Open containing folder");
  });
});

describe("relativePath", () => {
  it("is the path as seen from the folder, with the path's own separators", () => {
    expect(relativePath("/work/app/img/a.png", "/work/app")).toBe("img/a.png");
    expect(relativePath("C:\\Work\\App\\img\\a.png", "c:/work/app/")).toBe("img\\a.png");
  });

  it("is null outside of the folder", () => {
    expect(relativePath("/work/app-two/a.png", "/work/app")).toBeNull();
    expect(relativePath("/Work/app/a.png", "/work/app")).toBeNull();
    expect(relativePath("/work/app", "/work/app")).toBeNull();
    expect(relativePath("/a.png", "")).toBeNull();
  });
});

describe("placeInWindow", () => {
  const window = { width: 800, height: 600 };
  const size = { width: 200, height: 300 };

  it("opens at the anchor when there is room", () => {
    expect(placeInWindow({ x: 100, y: 50 }, size, window)).toEqual({ x: 100, y: 50 });
  });

  it("moves back inside the window near its edges", () => {
    expect(placeInWindow({ x: 790, y: 590 }, size, window)).toEqual({ x: 592, y: 292 });
    expect(placeInWindow({ x: -20, y: 0 }, size, window)).toEqual({ x: 8, y: 8 });
  });
});
