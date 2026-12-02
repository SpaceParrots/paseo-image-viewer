import { type PluginWorkspacePanelProps, useRpc, useSubscription, useWorkspace } from "@getpaseo/plugin/client";
import { copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { View } from "react-native";
import type { ImageRef } from "../shared/images";
import { type ViewerState, focusSessionRpc, removeFromGalleryRpc, viewerStateSubscription } from "../shared/rpc";
import { GalleryHeader } from "./gallery-header";
import { GalleryList } from "./gallery-list";
import type { Point } from "./geometry";
import { ImageMenu } from "./image-menu";
import { ImageStage, StageMessage } from "./image-stage";
import { SessionSwitcher } from "./session-switcher";

const EMPTY_HINT =
  "No images in this session yet. Images that the agent creates show up here. You can also ask it to open an image in the side panel, or run /image <path>.";

/**
 * The side panel: the gallery of one chat session. The daemon keeps the galleries, turns the
 * panel to the session that is being worked in and says which image to open on; stepping through
 * the gallery is local to this panel until the next image is explicitly shown.
 */
export function ViewerPanel({ workspaceId, theme, host }: PluginWorkspacePanelProps) {
  const [state, setState] = useState<ViewerState | null>(null);
  const subscription = useSubscription(viewerStateSubscription, { workspaceId }, setState);
  const removeFromGallery = useRpc(removeFromGalleryRpc);
  const focusSession = useRpc(focusSessionRpc);
  const baseDir = useWorkspace(workspaceId, (workspace) => workspace.directory);
  const toast = useToast();

  const [pickedPath, setPickedPath] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<Point | null>(null);

  // An image shown on request, or another session, takes over from whatever was picked by hand.
  const revision = state?.revision ?? 0;
  const agentId = state?.agentId ?? null;
  useEffect(() => {
    setPickedPath(null);
    setListOpen(false);
  }, [revision, agentId]);

  const report = (error: unknown) => toast.error(error instanceof Error ? error.message : String(error));
  const switcher = (
    <SessionSwitcher
      sessions={state?.sessions ?? []}
      currentAgentId={agentId}
      theme={theme}
      onSelect={(next) => focusSession({ workspaceId, agentId: next }).catch(report)}
    />
  );

  if (subscription.status === "error") {
    return <StageMessage text={subscription.error.message} theme={theme} danger />;
  }
  const images = state?.images ?? [];
  const find = (path: string | null | undefined) => images.find((entry) => entry.path === path);
  const image = find(pickedPath) ?? find(state?.currentPath) ?? images.at(-1);
  if (!state || !agentId || !image) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
        {switcher}
        <StageMessage text={state ? EMPTY_HINT : "Loading…"} theme={theme} />
      </View>
    );
  }

  const index = images.indexOf(image);
  const step = (direction: -1 | 1) =>
    setPickedPath(images[(index + direction + images.length) % images.length].path);

  const remove = (target: ImageRef) => {
    if (target.path === image.path) {
      // Stay where the removed image was: its successor moves up into this position.
      setPickedPath((images[index + 1] ?? images[index - 1])?.path ?? null);
    }
    removeFromGallery({ agentId, path: target.path }).catch(report);
  };

  const copyPath = () =>
    copyText(image.path).then(
      () => toast.show("Path copied"),
      () => toast.error("Could not copy the path"),
    );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
      {switcher}
      <GalleryHeader
        image={image}
        index={index}
        count={images.length}
        theme={theme}
        listOpen={listOpen}
        onStep={step}
        onToggleList={() => setListOpen((open) => !open)}
        onCopyPath={copyPath}
        onRemove={() => remove(image)}
        onOpenMenu={setMenuAnchor}
      />
      {listOpen ? (
        <GalleryList
          images={images}
          selectedPath={image.path}
          theme={theme}
          onSelect={(picked) => {
            setPickedPath(picked.path);
            setListOpen(false);
          }}
          onRemove={remove}
        />
      ) : (
        <ImageStage image={image} theme={theme} />
      )}
      <ImageMenu
        image={image}
        anchor={menuAnchor}
        theme={theme}
        scope={{ hostId: host.id, workspaceId, agentId: agentId.startsWith("workspace:") ? null : agentId, baseDir }}
        canOpenToSide={false}
        onClose={() => setMenuAnchor(null)}
        onRemoveFromGallery={() => remove(image)}
        // The daemon renames the gallery entry; follow it so the panel stays on the same image.
        onFileChange={(change) => {
          if (change.type === "renamed") setPickedPath(change.image.path);
        }}
      />
    </View>
  );
}
