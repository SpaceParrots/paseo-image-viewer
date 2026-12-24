import { type PluginTimelineItemProps, useAgent } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { ImageRef, ImageRow, RowImage } from "../shared/images";
import type { Theme } from "./controls";
import { type Point, thumbnailSize } from "./geometry";
import { ImageMenu, type ImageMenuScope } from "./image-menu";
import { imageFacts } from "./image-stage";
import { Lightbox } from "./lightbox";
import { CHAT_PREVIEW_EDGE, Preview } from "./preview";
import { onContextMenu } from "./web";

function Thumbnail({
  image,
  alone,
  theme,
  onPress,
  onMenu,
}: {
  image: RowImage;
  alone: boolean;
  theme: Theme;
  onPress: () => void;
  /** Right-click, or a long press on touch screens. */
  onMenu: (anchor: Point) => void;
}) {
  const size = thumbnailSize(image, alone);

  const ref = useRef<View>(null);
  const menuRef = useRef(onMenu);
  menuRef.current = onMenu;
  useEffect(() => onContextMenu(ref.current, (point) => menuRef.current(point)), []);

  const tile = (
    <Pressable
      ref={ref}
      accessibilityRole="imagebutton"
      accessibilityLabel={`Open ${image.name}`}
      onPress={onPress}
      onLongPress={(event) => onMenu({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY })}
      style={{
        ...size,
        maxWidth: "100%",
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <Preview image={image} box={size} maxEdge={CHAT_PREVIEW_EDGE} theme={theme} />
    </Pressable>
  );
  if (!image.caption) return tile;
  return (
    <View style={{ width: size.width, maxWidth: "100%", gap: 4 }}>
      {tile}
      <Text style={{ fontSize: 12, lineHeight: 16, color: theme.colors.foreground }}>{image.caption}</Text>
    </View>
  );
}

/** The chat row: thumbnails that open the detail view when pressed and a menu when right-clicked. */
export function ImageRowItem({ agentId, item, theme, host }: PluginTimelineItemProps<ImageRow>) {
  const { images, caption } = item.data;
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ image: ImageRef; anchor: Point } | null>(null);
  const workspaceId = useAgent(agentId, (agent) => agent.workspaceId) ?? null;
  const baseDir = useAgent(agentId, (agent) => agent.cwd) ?? null;
  const scope: ImageMenuScope = { hostId: host.id, workspaceId, agentId, baseDir };
  const alone = images.length === 1;

  return (
    <View style={{ gap: 6, paddingVertical: 6 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {images.map((image, index) => (
          <Thumbnail
            key={image.path}
            image={image}
            alone={alone}
            theme={theme}
            onPress={() => setOpenIndex(index)}
            onMenu={(anchor) => setMenu({ image, anchor })}
          />
        ))}
      </View>
      <Text style={{ fontSize: 12, lineHeight: 17, color: theme.colors.foregroundMuted }}>
        {caption ?? (alone ? `${images[0].name} · ${imageFacts(images[0])}` : `${images.length} images`)}
      </Text>
      <Lightbox images={images} index={openIndex} theme={theme} scope={scope} onIndexChange={setOpenIndex} />
      <ImageMenu
        image={menu?.image ?? images[0]}
        anchor={menu?.anchor ?? null}
        theme={theme}
        scope={scope}
        onClose={() => setMenu(null)}
      />
    </View>
  );
}
