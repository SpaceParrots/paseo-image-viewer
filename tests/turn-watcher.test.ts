import type { PaseoApi } from "@getpaseo/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createShownImages } from "../server/chat-rows";
import { type TurnEntry, createTurnWatcher, mentionedImagePaths } from "../server/turn-watcher";
import { createViewerStore } from "../server/viewer-store";
import type { ImageRow } from "../shared/images";
import { type TempDir, createTempDir, pngHeader } from "./fixtures";

const TURN_STARTED_AT = 1_700_000_100_000;
const BEFORE_TURN = TURN_STARTED_AT - 60_000;
const DURING_TURN = TURN_STARTED_AT + 5_000;
const TURN = "turn-1";

let dir: TempDir;
beforeAll(async () => {
  dir = await createTempDir();
});
afterAll(() => dir.remove());

function assistant(text: string, turnId = TURN): TurnEntry {
  return { turnId, item: { type: "assistant_message", text } as TurnEntry["item"] };
}

function toolCall(detail: unknown, turnId = TURN): TurnEntry {
  return { turnId, item: { type: "tool_call", name: "Bash", detail } as TurnEntry["item"] };
}

/** A stand-in for the daemon API: serves `entries` as the timeline and records appended rows. */
function fakePaseo(entries: TurnEntry[]) {
  const append = vi.fn(async (_item: { id: string; data: ImageRow }) => ({ seq: 1, epoch: "e" }));
  const paseo = {
    agents: { ref: () => ({ timeline: { append, refetch: async () => ({ entries }) } }) },
  } as unknown as PaseoApi;
  return { paseo, append, rows: () => append.mock.calls.map(([item]) => item) };
}

function setup(entries: TurnEntry[]) {
  const store = createViewerStore();
  const shown = createShownImages();
  const watcher = createTurnWatcher(shown, store, () => TURN_STARTED_AT);
  const agent = { id: "agent", cwd: dir.path, workspaceId: "ws" };
  return { ...fakePaseo(entries), store, shown, watcher, agent };
}

describe("mentionedImagePaths", () => {
  it("reads assistant messages and tool calls, not what the user wrote", () => {
    const entries: TurnEntry[] = [
      { turnId: TURN, item: { type: "user_message", text: "look at old.png" } as TurnEntry["item"] },
      assistant("Rendered out/a.png"),
      toolCall({ input: { command: "render --out b.png" }, output: "done" }),
    ];
    expect(mentionedImagePaths(entries)).toEqual(["out/a.png", "b.png"]);
  });
});

describe("turn watcher", () => {
  it("shows images the agent changed during the turn and skips older ones", async () => {
    const fresh = await dir.write("fresh.png", pngHeader(10, 10), DURING_TURN);
    await dir.write("old.png", pngHeader(10, 10), BEFORE_TURN);
    const { watcher, paseo, agent, rows } = setup([assistant("Wrote fresh.png, compared with old.png.")]);

    watcher.turnStarted(agent.id);
    await watcher.turnEnded(paseo, agent, TURN);

    expect(rows()).toHaveLength(1);
    expect(rows()[0].id).toBe(`turn-${TURN}`);
    expect(rows()[0].data.images.map((image) => image.path)).toEqual([fresh]);
  });

  it("ignores entries of other turns", async () => {
    await dir.write("earlier.png", pngHeader(10, 10), DURING_TURN);
    const { watcher, paseo, agent, append } = setup([assistant("Wrote earlier.png", "turn-0")]);

    watcher.turnStarted(agent.id);
    await watcher.turnEnded(paseo, agent, TURN);

    expect(append).not.toHaveBeenCalled();
  });

  it("does not show an image the chat already shows", async () => {
    await dir.write("shown.png", pngHeader(10, 10), DURING_TURN);
    const { watcher, paseo, agent, append } = setup([assistant("Wrote shown.png")]);

    watcher.turnStarted(agent.id);
    await watcher.turnEnded(paseo, agent, TURN);
    watcher.turnStarted(agent.id);
    await watcher.turnEnded(paseo, agent, TURN);

    expect(append).toHaveBeenCalledTimes(1);
  });

  it("shows at most six images per turn", async () => {
    const names = Array.from({ length: 8 }, (_unused, index) => `many-${index}.png`);
    await Promise.all(names.map((name) => dir.write(name, pngHeader(10, 10), DURING_TURN)));
    const { watcher, paseo, agent, rows } = setup([assistant(`Wrote ${names.join(" ")}`)]);

    watcher.turnStarted(agent.id);
    await watcher.turnEnded(paseo, agent, TURN);

    expect(rows()[0].data.images).toHaveLength(6);
  });

  it("follows a chat directive for an image that is not new", async () => {
    const path = await dir.write("existing.png", pngHeader(10, 10), BEFORE_TURN);
    const { watcher, paseo, agent, rows } = setup([assistant(`Here it is.\nShow image in chat: ${path}`)]);

    watcher.turnStarted(agent.id);
    await watcher.turnEnded(paseo, agent, TURN);

    expect(rows()[0].data.images.map((image) => image.path)).toEqual([path]);
  });

  it("shows an image again when a directive asks for it", async () => {
    const path = await dir.write("again.png", pngHeader(10, 10), BEFORE_TURN);
    const { watcher, paseo, agent, append } = setup([assistant(`Show image in chat: ${path}.`)]);

    await watcher.turnEnded(paseo, agent, TURN);
    await watcher.turnEnded(paseo, agent, TURN);

    expect(append).toHaveBeenCalledTimes(2);
  });

  it("follows the last side panel directive", async () => {
    const first = await dir.write("panel-1.png", pngHeader(10, 10), BEFORE_TURN);
    const second = await dir.write("panel-2.png", pngHeader(10, 10), BEFORE_TURN);
    const { watcher, paseo, agent, store, append } = setup([
      assistant(`Open image in side panel: ${first}\nOpen image in side panel: ${second}`),
    ]);
    const requests = vi.fn();
    store.onPanelRequest(requests);

    await watcher.turnEnded(paseo, agent, TURN);

    expect(store.get("ws").currentPath).toBe(second);
    expect(requests).toHaveBeenCalledExactlyOnceWith({ workspaceId: "ws", agentId: "agent" });
    expect(append).not.toHaveBeenCalled();
  });

  it("ignores directives that name a missing file", async () => {
    const { watcher, paseo, agent, store, append } = setup([
      assistant("Show image in chat: nowhere.png\nOpen image in side panel: nowhere.png"),
    ]);

    await watcher.turnEnded(paseo, agent, TURN);

    expect(append).not.toHaveBeenCalled();
    expect(store.get("ws").currentPath).toBeNull();
  });

  it("calls nothing new when the turn start was never seen", async () => {
    await dir.write("unknown-start.png", pngHeader(10, 10), DURING_TURN);
    const { watcher, paseo, agent, append } = setup([assistant("Wrote unknown-start.png")]);

    await watcher.turnEnded(paseo, agent, TURN);

    expect(append).not.toHaveBeenCalled();
  });

  it("does nothing for a turn without an id", async () => {
    const { watcher, paseo, agent, append } = setup([assistant("Wrote fresh.png")]);

    watcher.turnStarted(agent.id);
    await watcher.turnEnded(paseo, agent, null);

    expect(append).not.toHaveBeenCalled();
  });
});
