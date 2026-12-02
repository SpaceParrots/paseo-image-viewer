import type { PaseoApi } from "@getpaseo/client";
import type { ImageRef } from "../shared/images";
import { type ShownImages, appendImageRow } from "./chat-rows";
import { parseDirectives } from "./directives";
import { describeImage } from "./image-files";
import { collectStrings, findImagePaths } from "./path-scan";
import type { ViewerStore } from "./viewer-store";

/** A turn that produces more images than this shows the first ones only. */
export const MAX_IMAGES_PER_TURN = 6;

/** Paths checked on disk per turn; a directory listing can mention thousands. */
const MAX_CANDIDATES = 60;

/** Files opened at the same time while checking candidates. */
const CHECK_CONCURRENCY = 8;

/** File systems round modification times; allow for that when comparing with the turn start. */
const CLOCK_SLACK_MS = 2000;

/** The timeline item types whose text can name an image the agent just produced. */
const SCANNED_ITEM_TYPES = new Set(["assistant_message", "tool_call"]);

/** A timeline entry, reduced to what the watcher reads. */
export interface TurnEntry {
  turnId?: string;
  item: { type: string };
}

export interface TurnAgent {
  id: string;
  cwd: string;
  workspaceId: string | null;
}

/** Every image path the agent mentioned in these entries, in order of first mention. */
export function mentionedImagePaths(entries: readonly TurnEntry[]): string[] {
  const paths = entries
    .filter((entry) => SCANNED_ITEM_TYPES.has(entry.item.type))
    .flatMap((entry) => collectStrings(entry.item))
    .flatMap(findImagePaths);
  return [...new Set(paths)].slice(0, MAX_CANDIDATES);
}

function assistantText(entries: readonly TurnEntry[]): string {
  return entries
    .filter((entry) => entry.item.type === "assistant_message")
    .flatMap((entry) => collectStrings(entry.item))
    .join("\n");
}

/** Describes the paths that name real images; anything else is dropped without complaint. */
async function describeExisting(paths: readonly string[], cwd: string): Promise<ImageRef[]> {
  const found: ImageRef[] = [];
  for (let start = 0; start < paths.length; start += CHECK_CONCURRENCY) {
    const batch = paths.slice(start, start + CHECK_CONCURRENCY);
    const results = await Promise.allSettled(batch.map((path) => describeImage(path, cwd)));
    found.push(...results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : [])));
  }
  return found;
}

/** Two spellings of one file resolve to the same absolute path; keep the first. */
function uniqueByPath(images: readonly ImageRef[]): ImageRef[] {
  const seen = new Set<string>();
  return images.filter((image) => !seen.has(image.path) && seen.add(image.path));
}

export interface TurnWatcher {
  turnStarted(agentId: string): void;
  /** Acts on the turn that just ended. Resolves once the chat row and the panel are up to date. */
  turnEnded(paseo: PaseoApi, agent: TurnAgent, turnId: string | null): Promise<void>;
  forget(agentId: string): void;
}

/**
 * Looks at each finished turn and shows what it has to show:
 *
 * - images the agent created or changed, meaning it mentioned the path and the file's
 *   modification time falls inside the turn, so images that were only read or listed stay out;
 * - images named in a "Show image in chat" directive;
 * - the image of the last "Open image in side panel" directive, in the side panel.
 *
 * Every image that reaches the chat also joins the workspace's gallery.
 */
export function createTurnWatcher(
  shown: ShownImages,
  store: ViewerStore,
  now: () => number = Date.now,
): TurnWatcher {
  const turnStarts = new Map<string, number>();

  async function createdDuringTurn(entries: readonly TurnEntry[], agent: TurnAgent, startedAt: number | undefined) {
    // Without a recorded start (the plugin loaded mid-turn) nothing can be called new.
    if (startedAt === undefined) return [];
    const mentioned = await describeExisting(mentionedImagePaths(entries), agent.cwd);
    return mentioned.filter((image) => image.modifiedAt >= startedAt - CLOCK_SLACK_MS);
  }

  return {
    turnStarted(agentId) {
      turnStarts.set(agentId, now());
    },

    async turnEnded(paseo, agent, turnId) {
      const startedAt = turnStarts.get(agent.id);
      turnStarts.delete(agent.id);
      if (turnId === null) return;

      const page = await paseo.agents
        .ref(agent.id)
        .timeline.refetch({ direction: "tail", limit: 1, wholeTurns: true });
      const entries: TurnEntry[] = page.entries.filter((entry) => entry.turnId === turnId);
      const directives = parseDirectives(assistantText(entries));
      const pathsFor = (action: "chat" | "panel") =>
        directives.filter((directive) => directive.action === action).map((directive) => directive.path);

      const requested = await describeExisting(pathsFor("chat"), agent.cwd);
      // Only detected images are skipped when the chat shows them already; an explicit request
      // to show an image again is honoured.
      const created = (await createdDuringTurn(entries, agent, startedAt)).filter(
        (image) => !shown.has(agent.id, image),
      );
      const images = uniqueByPath([...requested, ...created]).slice(0, MAX_IMAGES_PER_TURN);
      if (images.length > 0) {
        await appendImageRow(paseo, agent.id, `turn-${turnId}`, { images, caption: null, source: "detected" });
        for (const image of images) {
          shown.mark(agent.id, image);
          if (agent.workspaceId) store.add({ agentId: agent.id, workspaceId: agent.workspaceId }, image);
        }
      }

      const [forPanel] = await describeExisting(pathsFor("panel").slice(-1), agent.cwd);
      if (forPanel && agent.workspaceId) {
        store.show({ agentId: agent.id, workspaceId: agent.workspaceId }, forPanel);
        store.requestPanel({ workspaceId: agent.workspaceId, agentId: agent.id });
      }
    },

    forget(agentId) {
      turnStarts.delete(agentId);
    },
  };
}
