import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createAgentTools } from "../server/agent-tools";
import { createShownImages } from "../server/chat-rows";
import { createViewerStore } from "../server/viewer-store";
import { imageRowSchema } from "../shared/images";
import { type TempDir, createTempDir, pngHeader } from "./fixtures";

let dir: TempDir;
beforeAll(async () => {
  dir = await createTempDir();
  await dir.write("a.png", pngHeader(1, 1));
  await dir.write("b.png", pngHeader(2, 2));
});
afterAll(() => dir.remove());

function setup() {
  const store = createViewerStore();
  const append = vi.fn(async (_item: { data: unknown }) => ({ seq: 1, epoch: "e" }));
  const tool = createAgentTools(store, createShownImages()).find((entry) => entry.name === "show_images");
  if (!tool) throw new Error("show_images is missing");
  const context = {
    agent: { id: "chat", cwd: dir.path, workspaceId: "ws" },
    paseo: { agents: { ref: () => ({ timeline: { append } }) } },
  } as unknown as Parameters<typeof tool.execute>[1];
  const run = (input: unknown) => tool.execute(input as Parameters<typeof tool.execute>[0], context);
  return { store, append, run };
}

describe("show_images", () => {
  it("puts all images in one row, each with its caption, and in the gallery", async () => {
    const { store, append, run } = setup();
    const result = await run({ images: [{ path: "a.png", caption: "A: light" }, { path: "b.png" }], caption: "Pick one" });
    expect(result).toMatchObject({ text: "Showing a.png, b.png in the chat." });
    expect(append).toHaveBeenCalledOnce();
    expect(imageRowSchema.parse(append.mock.calls[0][0].data)).toMatchObject({
      caption: "Pick one",
      images: [{ name: "a.png", caption: "A: light" }, { name: "b.png", caption: null }],
    });
    expect(store.get("ws").images.map((image) => image.name)).toEqual(["a.png", "b.png"]);
    expect(store.get("ws").images[0]).not.toHaveProperty("caption");
  });

  it("shows the good ones and names the bad ones", async () => {
    const { append, run } = setup();
    const result = await run({ images: [{ path: "a.png" }, { path: "missing.png" }, { path: "./a.png" }] });
    expect(result).not.toMatchObject({ isError: true });
    expect(result).toMatchObject({ text: expect.stringMatching(/Not shown:\nCannot read .*missing\.png/) });
    expect((append.mock.calls[0][0].data as { images: unknown[] }).images).toHaveLength(1);
  });

  it("is an error when nothing can be shown", async () => {
    const { append, run } = setup();
    expect(await run({ images: [{ path: "missing.png" }] })).toMatchObject({ isError: true });
    expect(append).not.toHaveBeenCalled();
  });
});

describe("rows of earlier releases", () => {
  it("still match the row schema", () => {
    const image = { path: "/a.png", name: "a.png", bytes: 1, modifiedAt: 1, width: 1, height: 1 };
    expect(imageRowSchema.safeParse({ images: [image], caption: null, source: "tool" }).success).toBe(true);
  });
});
