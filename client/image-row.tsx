import { type PluginTimelineItemProps, useAgent } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Pressable, Text, View } from "react-native";
import type { ImageRef, ImageRow } from "../shared/images";
import type { Theme } from "./controls";
import { type Point, thumbnailSize } from "./geometry";
import { ImageMenu, type ImageMenuScope } from "./image-menu";
import { imageFacts } from "./image-stage";
import { Lightbox } from "./lightbox";
import { type ImageUriState, useImageUri } from "./use-image";
import { onContextMenu } from "./web";

function Thumbnail({
  image,
  alone,
  theme,
  onPress,
  onMenu,
}: {
  image: ImageRef;
  alone: boolean;
  theme: Theme;
  onPress: () => void;
  /** Right-click, or a long press on touch screens. */
  onMenu: (anchor: Point) => void;
}) {
  const loaded = useImageUri(image);
  const [undisplayable, setUndisplayable] = useState(false);
  const state: ImageUriState = undisplayable
    ? { status: "error", message: "This app cannot display this image format." }
    : loaded;
  const size = thumbnailSize(image, alone);

  const ref = useRef<View>(null);
  const menuRef = useRef(onMenu);
  menuRef.current = onMenu;
  useEffect(() => onContextMenu(ref.current, (point) => menuRef.current(point)), []);

  return (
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
      {state.status === "ready" ? (
        <Image
          source={{ uri: state.uri }}
          resizeMode="contain"
          onError={() => setUndisplayable(true)}
          style={{ width: "100%", height: "100%" }}
        />
      ) : state.status === "loading" ? (
        <ActivityIndicator color={theme.colors.foregroundMuted} />
      ) : (
        <View style={{ alignItems: "center", gap: 6, padding: 10 }}>
          <Icon name="ImageOff" size={18} color={theme.colors.foregroundMuted} />
          <Text numberOfLines={3} style={{ fontSize: 11, textAlign: "center", color: theme.colors.foregroundMuted }}>
            {state.message}
          </Text>
        </View>
      )}
    </Pressable>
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
