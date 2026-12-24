import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createAgentTools } from "./server/agent-tools";
import { createShownImages } from "./server/chat-rows";
import { AGENT_INSTRUCTIONS } from "./server/directives";
import { deleteImage, duplicateImage, renameImage, revealImage } from "./server/file-actions";
import { createGalleryWriter, galleryFilePath, readGalleries, versionsFolder } from "./server/gallery-file";
import { describeImage, loadImage, loadThumbnail, resolveImagePath } from "./server/image-files";
import { createTurnWatcher } from "./server/turn-watcher";
import { createVersionStore } from "./server/version-store";
import { type ViewerStore, createViewerStore, workspaceSession } from "./server/viewer-store";
import {
  deleteFileRpc,
  duplicateFileRpc,
  focusSessionRpc,
  hostInfoRpc,
  imageVersionsRpc,
  panelRequestSubscription,
  readImageRpc,
  readThumbnailRpc,
  removeFromGalleryRpc,
  renameFileRpc,
  revealFileRpc,
  showInPanelRpc,
  viewerStateSubscription,
  workspaceImagesRpc,
} from "./shared/rpc";

/** Sends events to a subscriber. One that left mid-send must not take the plugin process down. */
function deliver<Event>(push: (event: Event) => Promise<void>): (event: Event) => void {
  return (event) => {
    push(event).catch((error: unknown) => console.error("[image-viewer] could not reach a subscriber:", error));
  };
}

/** Runs `unsubscribe` when the subscriber leaves, including when it already has. */
function untilAborted(signal: AbortSignal, unsubscribe: () => void): void {
  if (signal.aborted) unsubscribe();
  else signal.addEventListener("abort", unsubscribe, { once: true });
}

/** Fills the galleries from the last run. Files that are gone or no longer images are left out. */
async function restoreGalleries(store: ViewerStore, file: string): Promise<void> {
  const saved = await readGalleries(file);
  for (const [agentId, { workspaceId, paths }] of Object.entries(saved)) {
    const described = await Promise.allSettled(paths.map((path) => describeImage(path, null)));
    store.restore(
      { agentId, workspaceId },
      described.flatMap((result) => (result.status === "fulfilled" ? [result.value] : [])),
    );
  }
}

export default function contribute(server: PluginServerContext) {
  const store = createViewerStore();
  const galleryFile = galleryFilePath();
  const writer = createGalleryWriter(galleryFile, store.snapshot);
  const versions = createVersionStore(versionsFolder());
  const keepVersions = () => {
    versions
      .sync(store.allImages())
      .catch((error: unknown) => console.error("[image-viewer] could not keep image versions:", error));
  };
  const restored = restoreGalleries(store, galleryFile)
    .catch((error: unknown) => console.error("[image-viewer] could not restore the galleries:", error))
    // Saving starts after the restore, so an early change cannot overwrite the saved file.
    .then(() => {
      // Covers what changed during the restore, and drops the files that are gone.
      // Versions also wait for the restore: until then their files would look abandoned.
      const save = () => {
        writer.schedule();
        keepVersions();
      };
      save();
      return store.onChange(save);
    });

  const shown = createShownImages();
  const watcher = createTurnWatcher(shown, store);
  const tools = createAgentTools(store, shown);

  server.handle(readImageRpc, ({ path }) => loadImage(path));
  server.handle(readThumbnailRpc, ({ path, maxEdge }) => loadThumbnail(path, maxEdge));

  server.handle(imageVersionsRpc, async ({ path }) => {
    const current = await describeImage(path, null);
    return { current, versions: await versions.list(current) };
  });

  server.handle(showInPanelRpc, async ({ workspaceId, agentId, path, cwd }) => {
    const image = await describeImage(path, cwd);
    // Without a chat, as from the Files browser, the image joins the gallery on display.
    const session = agentId ?? store.get(workspaceId).agentId;
    store.show(session ? { agentId: session, workspaceId } : workspaceSession(workspaceId), image);
    store.requestPanel({ workspaceId, agentId });
    return { image };
  });

  server.handle(removeFromGalleryRpc, ({ agentId, path }) => {
    store.remove(agentId, path);
    return {};
  });

  server.handle(focusSessionRpc, ({ path, ...session }) => {
    store.focus(session, path);
    return {};
  });

  server.handle(workspaceImagesRpc, ({ workspaceId }) => ({ entries: store.workspaceImages(workspaceId) }));

  server.handle(hostInfoRpc, () => ({ platform: process.platform }));

  server.handle(revealFileRpc, async ({ path }) => {
    await revealImage(path);
    return {};
  });

  server.handle(renameFileRpc, async ({ path, name }) => {
    const image = await renameImage(path, name);
    const oldPath = resolveImagePath(path, null);
    // Both in one go: the versions are queued first, and no clean-up that still goes by the old
    // path can get in between and take the moved ones for abandoned.
    const moved = versions.rename(oldPath, image.path);
    store.renameFile(oldPath, image);
    // Losing the versions is no reason to report a rename that worked as failed.
    await moved.catch((error: unknown) => console.error("[image-viewer] could not move image versions:", error));
    return { image };
  });

  server.handle(duplicateFileRpc, async ({ path }) => ({ image: await duplicateImage(path) }));

  server.handle(deleteFileRpc, async ({ path }) => {
    const image = await deleteImage(path);
    store.removeFile(image.path);
    return {};
  });

  // Subscriptions stay open until the subscriber leaves; the handlers only wire up listeners.
  server.handle(viewerStateSubscription, ({ workspaceId }, { push, signal }) => {
    const send = deliver(push);
    send(store.get(workspaceId));
    untilAborted(signal, store.subscribe(workspaceId, send));
  });

  server.handle(panelRequestSubscription, (_input, { push, signal }) => {
    untilAborted(signal, store.onPanelRequest(deliver(push)));
  });

  const removeHooks = [
    // Tools reach the agent only where the host injects Paseo tools; the instructions describe
    // the directive lines that work everywhere. Helper agents hidden from the user get neither.
    server.addHook("agent.open.before", async ({ request }) => {
      if (request.background) return;
      return {
        ...request,
        tools: [...request.tools, ...tools],
        appendSystemPrompt: [...(request.appendSystemPrompt ?? []), AGENT_INSTRUCTIONS],
      };
    }),
    server.addHook("agent.turn.before", async ({ agent }) => {
      watcher.turnStarted(agent.id);
      // The panel follows the chat that is being worked in.
      if (agent.workspaceId && !agent.background) store.focus({ agentId: agent.id, workspaceId: agent.workspaceId });
    }),
    server.addHook("agent.turn.after", async ({ agent, turnId }, { paseo }) => {
      try {
        await watcher.turnEnded(paseo, agent, turnId);
      } catch (error) {
        // A failed scan must not surface as a failed turn; the plugin log keeps the reason.
        console.error("[image-viewer] could not show this turn's images:", error);
      }
    }),
    server.addHook("agent.archive.after", async ({ agent }) => {
      store.forget(agent.id);
    }),
    server.addHook("agent.close.after", async ({ agent }) => {
      watcher.forget(agent.id);
      shown.forget(agent.id);
    }),
  ];

  return () => {
    for (const remove of removeHooks) remove();
    // Paseo waits for this, so the last changes are on disk before the plugin stops.
    return restored.then((stopSaving) => {
      stopSaving();
      return writer.flush();
    });
  };
}
