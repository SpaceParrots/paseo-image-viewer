import { useRpc } from "@getpaseo/plugin/client";
import { Icon, copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, View } from "react-native";
import type { RowImage } from "../shared/images";
import { showInPanelRpc } from "../shared/rpc";
import { IconButton, type Theme } from "./controls";
import { ImageCard } from "./gallery-header";
import type { Point } from "./geometry";
import { ImageMenu, type ImageMenuScope } from "./image-menu";
import { ImageStage } from "./image-stage";
import { useEscapeGuard } from "./use-escape-guard";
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
  images: readonly RowImage[];
  /** The image on display; null closes the lightbox. */
  index: number | null;
  theme: Theme;
  scope: ImageMenuScope;
  onIndexChange(index: number | null): void;
}

/**
 * The detail view: one image over the whole window, zoomable. Escape closes it, or ends a
 * comparison first; the arrow keys step through the other images of the same chat row.
 */
export function Lightbox({ images, index, theme, scope, onIndexChange }: LightboxProps) {
  const image = index === null ? null : images[index];
  const count = images.length;
  const toast = useToast();
  const showInPanel = useRpc(showInPanelRpc);
  const [menuAnchor, setMenuAnchor] = useState<Point | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [comparingPath, setComparingPath] = useState<string | null>(null);
  const [stageMenuOpen, setStageMenuOpen] = useState(false);
  const menuBusy = menuAnchor !== null || dialogOpen || stageMenuOpen;
  const comparing = image !== null && comparingPath === image.path;
  // Before the key listener below, so that it sees Escape first.
  useEscapeGuard(index !== null);

  useEffect(() => {
    // While the menu or one of its dialogs is open, the keys belong to it.
    if (index === null || menuBusy) return;
    return onKeyDown((key) => {
      if (key === "Escape" && comparing) setComparingPath(null);
      else if (key === "Escape") onIndexChange(null);
      else if (key === "ArrowLeft" && count > 1) onIndexChange((index + count - 1) % count);
      else if (key === "ArrowRight" && count > 1) onIndexChange((index + 1) % count);
      else return false;
      return true;
    });
  }, [index, count, menuBusy, comparing, onIndexChange]);

  if (index === null || !image) return null;
  const close = () => {
    setComparingPath(null);
    onIndexChange(null);
  };
  /** What a request to leave does: end the comparison, else close. */
  const back = () => (comparing ? setComparingPath(null) : close());
  const step = (direction: -1 | 1) => onIndexChange((index + direction + count) % count);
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
    <Modal
      visible
      transparent
      animationType="fade"
      // Android's back button. On the web the modal calls this when Escape is released, which is
      // too late: the key listener above has acted on the press, so one Escape would count twice.
      onRequestClose={Platform.OS === "web" ? undefined : back}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1, backgroundColor: theme.colors.surface0 }}
      >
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
          {image.caption ? (
            <Text
              style={{
                paddingVertical: 8,
                paddingHorizontal: 16,
                textAlign: "center",
                fontSize: 13,
                lineHeight: 18,
                color: theme.colors.foreground,
              }}
            >
              {image.caption}
            </Text>
          ) : null}
          <ImageStage
            image={image}
            neighbours={images}
            theme={theme}
            agentId={agentId}
            comparing={comparing}
            onComparingChange={(on) => setComparingPath(on ? image.path : null)}
            onMenuChange={setStageMenuOpen}
            onStep={count > 1 ? step : undefined}
            onSent={close}
          />
          {count > 1 && !comparing ? (
            <>
              <StepButton
                direction="previous"
                theme={theme}
                onPress={() => step(-1)}
              />
              <StepButton direction="next" theme={theme} onPress={() => step(1)} />
            </>
          ) : null}
        </View>
      </KeyboardAvoidingView>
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
