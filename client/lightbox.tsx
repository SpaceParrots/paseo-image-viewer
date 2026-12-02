import { useRpc } from "@getpaseo/plugin/client";
import { Icon, copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Modal, Pressable, View } from "react-native";
import type { ImageRef } from "../shared/images";
import { showInPanelRpc } from "../shared/rpc";
import { IconButton, type Theme } from "./controls";
import { ImageCard } from "./gallery-header";
import type { Point } from "./geometry";
import { ImageMenu, type ImageMenuScope } from "./image-menu";
import { ImageStage } from "./image-stage";
import { onKeyDown } from "./web";

function StepButton({
  direction,
  theme,
  onPress,
}: {
  direction: "previous" | "next";
  theme: Theme;
  onPress: () => void;
}) {
  const previous = direction === "previous";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={previous ? "Previous image" : "Next image"}
      onPress={onPress}
      style={{
        position: "absolute",
        top: "50%",
        marginTop: -20,
        ...(previous ? { left: 12 } : { right: 12 }),
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <Icon name={previous ? "ChevronLeft" : "ChevronRight"} size={20} color={theme.colors.foreground} />
    </Pressable>
  );
}

export interface LightboxProps {
  images: readonly ImageRef[];
  /** The image on display; null closes the lightbox. */
  index: number | null;
  theme: Theme;
  scope: ImageMenuScope;
  onIndexChange(index: number | null): void;
}

/**
 * The detail view: one image over the whole window, zoomable. Escape closes it; the arrow keys
 * step through the other images of the same chat row.
 */
export function Lightbox({ images, index, theme, scope, onIndexChange }: LightboxProps) {
  const image = index === null ? null : images[index];
  const count = images.length;
  const toast = useToast();
  const showInPanel = useRpc(showInPanelRpc);
  const [menuAnchor, setMenuAnchor] = useState<Point | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const menuBusy = menuAnchor !== null || dialogOpen;

  useEffect(() => {
    // While the menu or one of its dialogs is open, the keys belong to it.
    if (index === null || menuBusy) return;
    return onKeyDown((key) => {
      if (key === "Escape") onIndexChange(null);
      else if (key === "ArrowLeft" && count > 1) onIndexChange((index + count - 1) % count);
      else if (key === "ArrowRight" && count > 1) onIndexChange((index + 1) % count);
      else return false;
      return true;
    });
  }, [index, count, menuBusy, onIndexChange]);

  if (index === null || !image) return null;
  const close = () => onIndexChange(null);
  const copyPath = () =>
    copyText(image.path).then(
      () => toast.show("Path copied"),
      () => toast.error("Could not copy the path"),
    );

  const { workspaceId, agentId } = scope;
  const openToSide = workspaceId
    ? () =>
        showInPanel({ workspaceId, agentId, path: image.path, cwd: null }).then(close, (error: unknown) =>
          toast.error(error instanceof Error ? error.message : String(error)),
        )
    : null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 2,
            paddingVertical: 8,
            paddingHorizontal: 10,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.border,
            // Tooltips hang below the bar and must cover the image.
            zIndex: 10,
          }}
        >
          <ImageCard image={image} position={count > 1 ? `${index + 1} of ${count}` : undefined} theme={theme} />
          <IconButton icon="Copy" label="Copy path" theme={theme} onPress={copyPath} />
          {openToSide ? (
            <IconButton icon="PanelRight" label="Open to the side" theme={theme} onPress={openToSide} />
          ) : null}
          <IconButton icon="Ellipsis" label="More actions" theme={theme} onPressAt={setMenuAnchor} />
          <IconButton icon="X" label="Close" theme={theme} onPress={close} />
        </View>
        <View style={{ flex: 1 }}>
          <ImageStage image={image} theme={theme} />
          {count > 1 ? (
            <>
              <StepButton
                direction="previous"
                theme={theme}
                onPress={() => onIndexChange((index + count - 1) % count)}
              />
              <StepButton direction="next" theme={theme} onPress={() => onIndexChange((index + 1) % count)} />
            </>
          ) : null}
        </View>
      </View>
      <ImageMenu
        image={image}
        anchor={menuAnchor}
        theme={theme}
        scope={scope}
        onClose={() => setMenuAnchor(null)}
        onOpenedToSide={close}
        onDialogChange={setDialogOpen}
        onFileChange={(change) => {
          // The row still points at the old file, so there is nothing left to look at here.
          if (change.type === "deleted") close();
        }}
      />
    </Modal>
  );
}
