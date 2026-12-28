import { type PluginWorkspacePanelProps, useRpc, useSubscription, useWorkspace } from "@getpaseo/plugin/client";
import { copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, View } from "react-native";
import type { ImageRef } from "../shared/images";
import {
  type ViewerState,
  type WorkspaceImage,
  focusSessionRpc,
  removeFromGalleryRpc,
  viewerStateSubscription,
  workspaceImagesRpc,
} from "../shared/rpc";
import { GalleryBrowser, type GalleryScope } from "./gallery-browser";
import { GalleryHeader } from "./gallery-header";
import { oncePerFile } from "./gallery-view";
import type { Point } from "./geometry";
import { ImageMenu } from "./image-menu";
import { ImageStage } from "./image-stage";
import { SessionSwitcher } from "./session-switcher";
import { StageMessage } from "./stage-message";
import { onKeyDownIn } from "./web";

const EMPTY_HINT =
  "No images in this session yet. Images that the agent creates show up here. You can also ask it to open an image in the side panel, or run /image <path>.";

const NO_IMAGES: readonly ImageRef[] = [];

/** The images of every chat of the workspace, loaded again after each change. Null until then. */
function useWorkspaceImages(workspaceId: string, enabled: boolean, state: ViewerState | null) {
  const load = useRpc(workspaceImagesRpc);
  const loadRef = useRef(load);
  loadRef.current = load;
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const [entries, setEntries] = useState<readonly WorkspaceImage[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    loadRef.current({ workspaceId }).then(
      (result) => {
        if (active) setEntries(result.entries);
      },
      (error: unknown) => {
        if (active) toastRef.current.error(error instanceof Error ? error.message : String(error));
      },
    );
    return () => {
      active = false;
    };
    // `state` arrives anew whenever a gallery of the workspace changes.
  }, [workspaceId, enabled, state]);
  return entries;
}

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
  const [scope, setScope] = useState<GalleryScope>("chat");
  const [comparingPath, setComparingPath] = useState<string | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<Point | null>(null);

  // An image shown on request, or another session, takes over from whatever was picked by hand.
  const revision = state?.revision ?? 0;
  const agentId = state?.agentId ?? null;
  useEffect(() => {
    setPickedPath(null);
    setListOpen(false);
    setComparingPath(null);
  }, [revision, agentId]);

  const images = state?.images ?? NO_IMAGES;
  const find = (path: string | null | undefined) => images.find((entry) => entry.path === path);
  const image = find(pickedPath) ?? find(state?.currentPath) ?? images.at(-1);
  const index = image ? images.indexOf(image) : -1;
  const step = (direction: -1 | 1) => {
    if (images.length > 1) setPickedPath(images[(index + direction + images.length) % images.length].path);
  };

  // The arrow keys belong to the panel only while it has the focus; the message box needs them too.
  const [root, setRoot] = useState<View | null>(null);
  const keys = useRef({ step, listOpen });
  keys.current = { step, listOpen };
  useEffect(
    () =>
      onKeyDownIn(root, (key) => {
        if (keys.current.listOpen || (key !== "ArrowLeft" && key !== "ArrowRight")) return false;
        // The focused button may belong to the image that goes away; the next key needs the focus too.
        root?.focus();
        keys.current.step(key === "ArrowLeft" ? -1 : 1);
        return true;
      }),
    [root],
  );

  const otherSessions = (state?.sessions ?? []).some((session) => session.agentId !== agentId);
  const wide = scope === "workspace" && otherSessions;
  const workspaceImages = useWorkspaceImages(workspaceId, listOpen && wide, state);
  const entries = useMemo(
    () =>
      wide && workspaceImages
        ? oncePerFile(workspaceImages, agentId)
        : images.map((entry) => ({ agentId: agentId ?? "", image: entry })),
    [wide, workspaceImages, images, agentId],
  );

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
  if (!state || !agentId || !image) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
        {switcher}
        <StageMessage text={state ? EMPTY_HINT : "Loading…"} theme={theme} />
      </View>
    );
  }

  const pick = (entry: WorkspaceImage) => {
    setListOpen(false);
    // The pressed tile is gone now; without this the arrow keys would have to wait for a click.
    root?.focus();
    if (entry.agentId === agentId) setPickedPath(entry.image.path);
    else focusSession({ workspaceId, agentId: entry.agentId, path: entry.image.path }).catch(report);
  };

  const remove = (target: ImageRef, from = agentId) => {
    if (from === agentId && target.path === image.path) {
      // Stay where the removed image was: its successor moves up into this position.
      setPickedPath((images[index + 1] ?? images[index - 1])?.path ?? null);
    }
    removeFromGallery({ agentId: from, path: target.path }).catch(report);
  };

  const copyPath = () =>
    copyText(image.path).then(
      () => toast.show("Path copied"),
      () => toast.error("Could not copy the path"),
    );

  const chatAgentId = agentId.startsWith("workspace:") ? null : agentId;
  return (
    <View
      ref={setRoot}
      // Makes a click anywhere in the panel give it the focus.
      {...(Platform.OS === "web" ? { tabIndex: 0 } : null)}
      style={{ flex: 1, backgroundColor: theme.colors.surface0, outlineWidth: 0 }}
    >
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
        <GalleryBrowser
          entries={entries}
          selectedPath={image.path}
          theme={theme}
          scope={wide ? "workspace" : "chat"}
          onScopeChange={otherSessions ? setScope : undefined}
          onSelect={pick}
          onRemove={(entry) => remove(entry.image, entry.agentId)}
        />
      ) : (
        <ImageStage
          image={image}
          neighbours={images}
          theme={theme}
          agentId={chatAgentId}
          comparing={comparingPath === image.path}
          onComparingChange={(on) => setComparingPath(on ? image.path : null)}
          onStep={images.length > 1 ? step : undefined}
        />
      )}
      <ImageMenu
        image={image}
        anchor={menuAnchor}
        theme={theme}
        scope={{ hostId: host.id, workspaceId, agentId: chatAgentId, baseDir }}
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
