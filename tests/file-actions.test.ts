import { readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  copyFileName,
  deleteImage,
  duplicateImage,
  renameImage,
  renamedFileName,
  revealCommand,
} from "../server/file-actions";
import { type TempDir, createTempDir, pngHeader } from "./fixtures";

let dir: TempDir;
beforeEach(async () => {
  dir = await createTempDir();
});
afterEach(() => dir.remove());

describe("renamedFileName", () => {
  it("keeps the extension, typed or not", () => {
    expect(renamedFileName("chart.png", "  sales ")).toBe("sales.png");
    expect(renamedFileName("chart.png", "sales.PNG")).toBe("sales.PNG");
    expect(renamedFileName("chart.png", "v1.2 final.png")).toBe("v1.2 final.png");
  });

  it("refuses another extension, empty names and path characters", () => {
    expect(() => renamedFileName("chart.png", "sales.jpg")).toThrow(/extension/);
    expect(() => renamedFileName("chart.png", "   ")).toThrow(/Enter/);
    expect(() => renamedFileName("chart.png", "..")).toThrow();
    for (const name of ["../up", "a/b", "a\\b", "c:d", "what?"]) {
      expect(() => renamedFileName("chart.png", name)).toThrow(/cannot contain/);
    }
  });
});

describe("renameImage", () => {
  it("renames inside the folder and returns the new image", async () => {
    const path = await dir.write("a.png", pngHeader(4, 3));
    const renamed = await renameImage(path, "b");
    expect(renamed).toMatchObject({ name: "b.png", width: 4, height: 3 });
    expect(dirname(renamed.path)).toBe(dirname(path));
    expect(await readdir(dir.path)).toEqual(["b.png"]);
  });

  it("never overwrites another file", async () => {
    const path = await dir.write("a.png", pngHeader(1, 1));
    await dir.write("b.png", pngHeader(2, 2));
    await expect(renameImage(path, "b")).rejects.toThrow(/already exists/);
    expect((await readdir(dir.path)).sort()).toEqual(["a.png", "b.png"]);
  });

  it("changes only the case of a name without losing the file", async () => {
    const path = await dir.write("a.png", pngHeader(1, 1));
    expect((await renameImage(path, "A")).name).toBe("A.png");
    expect(await readdir(dir.path)).toEqual(["A.png"]);
  });

  it("refuses files that are not images", async () => {
    const path = await dir.write("notes.txt", "hello");
    await expect(renameImage(path, "other")).rejects.toThrow();
  });
});

describe("duplicateImage", () => {
  it("names copies after the original", () => {
    expect(copyFileName("chart.png", 1)).toBe("chart copy.png");
    expect(copyFileName("chart.v2.png", 3)).toBe("chart.v2 copy 3.png");
  });

  it("copies to the first free name", async () => {
    const path = await dir.write("a.png", pngHeader(1, 1));
    expect((await duplicateImage(path)).name).toBe("a copy.png");
    expect((await duplicateImage(path)).name).toBe("a copy 2.png");
    expect((await readdir(dir.path)).sort()).toEqual(["a copy 2.png", "a copy.png", "a.png"]);
  });
});

describe("deleteImage", () => {
  it("deletes the file and says what it was", async () => {
    const path = await dir.write("a.png", pngHeader(1, 1));
    expect((await deleteImage(path)).name).toBe("a.png");
    expect(await readdir(dir.path)).toEqual([]);
  });

  it("refuses files that are not images", async () => {
    const path = await dir.write("notes.txt", "hello");
    await expect(deleteImage(path)).rejects.toThrow();
    expect(await readdir(dir.path)).toEqual(["notes.txt"]);
  });
});

describe("revealCommand", () => {
  it("selects the file in Explorer with the path quoted once", () => {
    expect(revealCommand("C:\\My Pictures\\a.png", "win32", {})).toEqual({
      command: "explorer.exe",
      args: ['/select,"C:\\My Pictures\\a.png"'],
      verbatim: true,
    });
  });

  it("starts the Explorer of the Windows folder and refuses quotes", () => {
    const { command } = revealCommand("C:\\a.png", "win32", { SystemRoot: "C:\\Windows" });
    expect(command).toBe(join("C:\\Windows", "explorer.exe"));
    expect(() => revealCommand('C:\\a" /x "b.png', "win32", {})).toThrow(/quote/);
  });

  it("selects the file in Finder and opens the folder elsewhere", () => {
    expect(revealCommand("/img/a.png", "darwin")).toMatchObject({ command: "open", args: ["-R", "/img/a.png"] });
    expect(revealCommand(join("img", "a.png"), "linux")).toMatchObject({ command: "xdg-open", args: ["img"] });
  });
});
