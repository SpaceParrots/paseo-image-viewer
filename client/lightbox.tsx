import type { PluginHostProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useEffect } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import type { ImageRef } from "../shared/images";
import { ImageStage, imageFacts } from "./image-stage";
import { onKeyDown } from "./web";

type Theme = PluginHostProps["theme"];

function HeaderButton({
  icon,
  label,
  theme,
  showLabel = false,
  onPress,
}: {
  icon: string;
  label: string;
  theme: Theme;
  showLabel?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingVertical: 7,
        paddingHorizontal: 10,
        borderRadius: 8,
        backgroundColor: theme.colors.surface2,
      }}
    >
      <Icon name={icon} size={16} color={theme.colors.foreground} />
      {showLabel ? <Text style={{ fontSize: 13, color: theme.colors.foreground }}>{label}</Text> : null}
    </Pressable>
  );
}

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
  compact: boolean;
  onIndexChange(index: number | null): void;
  /** Present when the image can move to the side panel. */
  onOpenInPanel?(image: ImageRef): void;
}

/**
 * The detail view: one image over the whole window, zoomable. Escape closes it; the arrow keys
 * step through the other images of the same chat row.
 */
export function Lightbox({ images, index, theme, compact, onIndexChange, onOpenInPanel }: LightboxProps) {
  const image = index === null ? null : images[index];
  const count = images.length;

  useEffect(() => {
    if (index === null) return;
    return onKeyDown((key) => {
      if (key === "Escape") onIndexChange(null);
      else if (key === "ArrowLeft" && count > 1) onIndexChange((index + count - 1) % count);
      else if (key === "ArrowRight" && count > 1) onIndexChange((index + 1) % count);
      else return false;
      return true;
    });
  }, [index, count, onIndexChange]);

  if (index === null || !image) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => onIndexChange(null)}>
      <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingVertical: 10,
            paddingHorizontal: 14,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.border,
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "600", color: theme.colors.foreground }}>
              {image.name}
            </Text>
            <Text numberOfLines={1} style={{ fontSize: 12, color: theme.colors.foregroundMuted }}>
              {count > 1 ? `${index + 1} of ${count} · ` : ""}
              {imageFacts(image)}
            </Text>
          </View>
          {onOpenInPanel ? (
            <HeaderButton
              icon="PanelRight"
              label="Open in side panel"
              theme={theme}
              showLabel={!compact}
              onPress={() => onOpenInPanel(image)}
            />
          ) : null}
          <HeaderButton icon="X" label="Close" theme={theme} onPress={() => onIndexChange(null)} />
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
    </Modal>
  );
}
