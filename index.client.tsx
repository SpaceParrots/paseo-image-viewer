import type { PluginClientContext } from "@getpaseo/plugin/client";
import { ImageFilePanel } from "./client/file-panel";
import { ImageRowItem } from "./client/image-row";
import { ViewerPanel } from "./client/viewer-panel";
import { IMAGE_EXTENSIONS, IMAGE_ROW_KIND, IMAGE_ROW_VERSION, imageRowSchema } from "./shared/images";
import { panelRequestSubscription, showInPanelRpc } from "./shared/rpc";

const PANEL_ID = "viewer";

export default function contribute(client: PluginClientContext) {
  const cleanups = [
    // Chat rows are appended by the daemon as plugin-owned items. This plugin registers no
    // timeline transformer, so it never competes with plugins that restyle the chat.
    client.addTimelineRenderer({
      kind: IMAGE_ROW_KIND,
      version: IMAGE_ROW_VERSION,
      schema: imageRowSchema,
      Component: ImageRowItem,
    }),

    client.addWorkspacePanel({
      id: PANEL_ID,
      title: "Image viewer",
      icon: "Image",
      locations: ["explorer", "workspace"],
      Component: ViewerPanel,
    }),

    // Makes the viewer an "Open with" choice for images opened from Paseo's Files browser.
    client.addFilePanel({
      id: "file",
      title: "Image viewer",
      icon: "Image",
      files: { extensions: [...IMAGE_EXTENSIONS] },
      Component: ImageFilePanel,
    }),

    client.addCommandCenterItem({
      id: "open-viewer",
      title: "Open image viewer",
      icon: "Image",
      keywords: ["image", "picture", "screenshot", "viewer", "preview"],
      context: "workspace",
      onSelect({ openPanel }) {
        openPanel(PANEL_ID, { location: "explorer" });
      },
    }),

    client.addSlashCommand({
      name: "image",
      description: "Open an image in the side panel",
      argumentHint: "[path]",
      context: "agent",
      async onSubmit({ args, agent, workspace, rpc, openPanel }) {
        if (!args) {
          openPanel(PANEL_ID, { location: "explorer" });
          return;
        }
        // The daemon answers with a panel request, which the subscription below turns into a panel.
        await rpc(showInPanelRpc, { workspaceId: workspace.id, agentId: agent.id, path: args, cwd: agent.cwd });
      },
    }),

    // The daemon asks for the panel when an agent calls `open_image_panel`, when `/image` runs,
    // and when "Open to the side" is chosen from an image's menu.
    client.subscribe(panelRequestSubscription, {}, ({ workspaceId, agentId }) => {
      client.openPanel(PANEL_ID, { workspaceId, agentId: agentId ?? undefined, location: "explorer" });
    }),
  ];

  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}
