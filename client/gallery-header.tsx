import { Icon } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import type { ImageRef } from "../shared/images";
import { IconButton, type Theme, WithTooltip } from "./controls";
import type { Point } from "./geometry";
import { imageFacts } from "./image-stage";

/**
 * The card that names the image on display. Hovering it shows the full path; pressing it opens
 * the list of images, when there is one to open.
 */
export function ImageCard({
  image,
  position,
  theme,
  expanded,
  onPress,
}: {
  image: ImageRef;
  /** "3 of 12" when the image is part of a gallery. */
  position?: string;
  theme: Theme;
  expanded?: boolean;
  onPress?: () => void;
}) {
  const facts = position ? `${position} · ${imageFacts(image)}` : imageFacts(image);
  return (
    <WithTooltip
      tooltip={image.path}
      accessibilityLabel={onPress ? `${image.name}. Choose another image` : image.name}
      theme={theme}
      onPress={onPress}
      wrapperStyle={{ flex: 1, minWidth: 0 }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 5,
        paddingHorizontal: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: theme.colors.foreground }}>
          {image.name}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 11, color: theme.colors.foregroundMuted }}>
          {facts}
        </Text>
      </View>
      {onPress ? (
        <Icon name={expanded ? "ChevronUp" : "ChevronDown"} size={15} color={theme.colors.foregroundMuted} />
      ) : null}
    </WithTooltip>
  );
}

export interface GalleryHeaderProps {
  image: ImageRef;
  /** Zero-based position of `image` among `count` images. */
  index: number;
  count: number;
  theme: Theme;
  listOpen: boolean;
  onStep: (direction: -1 | 1) => void;
  onToggleList: () => void;
  onCopyPath: () => void;
  onRemove: () => void;
  onOpenMenu: (anchor: Point) => void;
}

/** The side panel's top bar: step through the gallery, pick from it, and act on the image. */
export function GalleryHeader({
  image,
  index,
  count,
  theme,
  listOpen,
  onStep,
  onToggleList,
  onCopyPath,
  onRemove,
  onOpenMenu,
}: GalleryHeaderProps) {
  const alone = count < 2;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 2,
        paddingVertical: 6,
        paddingHorizontal: 6,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
        // Tooltips hang below the bar and must cover the image.
        zIndex: 10,
      }}
    >
      <IconButton
        icon="ChevronLeft"
        label="Previous image"
        theme={theme}
        align="left"
        disabled={alone}
        onPress={() => onStep(-1)}
      />
      <IconButton
        icon="ChevronRight"
        label="Next image"
        theme={theme}
        align="left"
        disabled={alone}
        onPress={() => onStep(1)}
      />
      <ImageCard
        image={image}
        position={`${index + 1} of ${count}`}
        theme={theme}
        expanded={listOpen}
        onPress={onToggleList}
      />
      <IconButton icon="Copy" label="Copy path" theme={theme} onPress={onCopyPath} />
      <IconButton icon="ImageMinus" label="Remove from gallery" theme={theme} onPress={onRemove} />
      <IconButton icon="Ellipsis" label="More actions" theme={theme} onPressAt={onOpenMenu} />
    </View>
  );
}
