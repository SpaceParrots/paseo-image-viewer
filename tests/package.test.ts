import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");

async function readJson(name: string): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(join(root, name), "utf8")) as Record<string, unknown>;
}

describe("published package", () => {
  it("ships the icon the manifest names, as a square PNG", async () => {
    const manifest = await readJson("paseo-plugin.json");
    const { files } = await readJson("package.json");
    expect(manifest.icon).toBe("assets/icon.png");
    expect(files).toContain("assets/icon.png");

    const png = await readFile(join(root, "assets/icon.png"));
    expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([512, 512]);
  });

  it("lists only screenshots that are in the repository", async () => {
    const { media } = await readJson("paseo-plugin.json");
    const base = "https://raw.githubusercontent.com/SpaceParrots/paseo-image-viewer/main/";
    expect(media).not.toHaveLength(0);
    for (const url of media as string[]) {
      expect(url.startsWith(base)).toBe(true);
      const png = await readFile(join(root, url.slice(base.length)));
      expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
    }
  });

  it("can be published to npm", async () => {
    const pkg = await readJson("package.json");
    expect(pkg.private).toBeUndefined();
  });
});
