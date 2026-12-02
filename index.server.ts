import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createAgentTools } from "./server/agent-tools";
import { createShownImages } from "./server/chat-rows";
import { AGENT_INSTRUCTIONS } from "./server/directives";
import { describeImage, loadImage } from "./server/image-files";
import { createTurnWatcher } from "./server/turn-watcher";
import { createViewerStore } from "./server/viewer-store";
import {
  panelRequestSubscription,
  readImageRpc,
  showInPanelRpc,
  viewerStateSubscription,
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

export default function contribute(server: PluginServerContext) {
  const store = createViewerStore();
  const shown = createShownImages();
  const watcher = createTurnWatcher(shown, store);
  const tools = createAgentTools(store, shown);

  server.handle(readImageRpc, ({ path }) => loadImage(path));

  server.handle(showInPanelRpc, async ({ workspaceId, agentId, path, cwd }) => {
    const image = await describeImage(path, cwd);
    store.show(workspaceId, image);
    store.requestPanel({ workspaceId, agentId });
    return { image };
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
    }),
    server.addHook("agent.turn.after", async ({ agent, turnId }, { paseo }) => {
      try {
        await watcher.turnEnded(paseo, agent, turnId);
      } catch (error) {
        // A failed scan must not surface as a failed turn; the plugin log keeps the reason.
        console.error("[image-viewer] could not show this turn's images:", error);
      }
    }),
    server.addHook("agent.close.after", async ({ agent }) => {
      watcher.forget(agent.id);
      shown.forget(agent.id);
    }),
  ];

  return () => {
    for (const remove of removeHooks) remove();
  };
}
