import { type PluginFilePanelProps, useFileUrl, useRpc, useWorkspace } from "@getpaseo/plugin/client";
import { Loading, copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { View } from "react-native";
import type { ImageRef } from "../shared/images";
import { showInPanelRpc } from "../shared/rpc";
import { IconButton } from "./controls";
import { ImageCard } from "./gallery-header";
import type { Point } from "./geometry";
import { type FileChange, ImageMenu } from "./image-menu";
import { PinnableImage } from "./pinnable-image";
import { StageMessage } from "./stage-message";

/**
 * The viewer as a file tab: what opens when an image is opened from Paseo's Files browser with
 * "Image viewer" chosen. Paseo supplies the file, so this view also works for remote hosts
 * without going through the plugin's own image RPC.
 */
export function ImageFilePanel({ file, workspaceId, theme, host }: PluginFilePanelProps) {
  const url = useFileUrl(file);
  const showInPanel = useRpc(showInPanelRpc);
  const baseDir = useWorkspace(workspaceId, (workspace) => workspace.directory);
  const toast = useToast();
  const [menuAnchor, setMenuAnchor] = useState<Point | null>(null);
  // Both are remembered per file, so they do not carry over when the tab gets another file.
  const [undisplayable, setUndisplayable] = useState<string | null>(null);
  const [change, setChange] = useState<{ path: string; change: FileChange } | null>(null);
  const changed = change?.path === file.path ? change.change : null;

  const report = (error: unknown) => toast.error(error instanceof Error ? error.message : String(error));
  // Paseo knows the file's size but not its pixels; the zoomable view measures those itself.
  const image: ImageRef = {
    path: file.path,
    name: file.name,
    bytes: file.size,
    modifiedAt: Date.parse(file.modifiedAt) || 0,
    width: null,
    height: null,
  };

  const copyPath = () => copyText(file.path).then(() => toast.show("Path copied"), report);
  const addToGallery = () =>
    showInPanel({ workspaceId, agentId: null, path: file.path, cwd: null }).catch(report);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 2,
          padding: 6,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
          zIndex: 10,
        }}
      >
        <ImageCard image={image} theme={theme} />
        <IconButton icon="Copy" label="Copy path" theme={theme} onPress={copyPath} />
        <IconButton icon="ImagePlus" label="Add to gallery" theme={theme} onPress={addToGallery} />
        <IconButton icon="Ellipsis" label="More actions" theme={theme} onPressAt={setMenuAnchor} />
      </View>
      {changed ? (
        <StageMessage
          text={
            changed.type === "deleted"
              ? `${file.name} was deleted. You can close this tab.`
              : `${file.name} is now ${changed.image.name}. Open it from the Files browser under its new name.`
          }
          theme={theme}
        />
      ) : url.status === "loading" ? (
        <Loading />
      ) : url.status === "error" ? (
        <StageMessage text={url.error.message} theme={theme} danger />
      ) : undisplayable === file.path ? (
        <StageMessage text={`This app cannot display ${file.name}.`} theme={theme} danger />
      ) : (
        <PinnableImage
          key={url.url}
          image={image}
          uri={url.url}
          theme={theme}
          agentId={null}
          onError={() => setUndisplayable(file.path)}
        />
      )}
      <ImageMenu
        image={image}
        anchor={menuAnchor}
        theme={theme}
        scope={{ hostId: host.id, workspaceId, agentId: null, baseDir }}
        downloadUrl={url.status === "ready" ? url.url : undefined}
        onFileChange={(next) => setChange({ path: file.path, change: next })}
        onClose={() => setMenuAnchor(null)}
      />
    </View>
  );
}
