import { type PluginHostProps, type PluginTimelineItemProps, useAgent, useRpc } from "@getpaseo/plugin/client";
import { Icon, useToast } from "@getpaseo/plugin/client/ui";
import { useCallback, useState } from "react";
import { ActivityIndicator, Image, Pressable, Text, View } from "react-native";
import type { ImageRef, ImageRow } from "../shared/images";
import { showInPanelRpc } from "../shared/rpc";
import { imageFacts } from "./image-stage";
import { Lightbox } from "./lightbox";
import { type ImageUriState, useImageUri } from "./use-image";
import { thumbnailSize } from "./geometry";

type Theme = PluginHostProps["theme"];

function Thumbnail({
  image,
  alone,
  theme,
  onPress,
}: {
  image: ImageRef;
  alone: boolean;
  theme: Theme;
  onPress: () => void;
}) {
  const loaded = useImageUri(image);
  const [undisplayable, setUndisplayable] = useState(false);
  const state: ImageUriState = undisplayable
    ? { status: "error", message: "This app cannot display this image format." }
    : loaded;
  const size = thumbnailSize(image, alone);
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={`Open ${image.name}`}
      onPress={onPress}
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

/** Sends an image to the side panel of the agent's workspace. Undefined until the agent is known. */
function useOpenInPanel(agentId: string, onOpened: () => void) {
  const workspaceId = useAgent(agentId, (agent) => agent.workspaceId);
  const showInPanel = useRpc(showInPanelRpc);
  const toast = useToast();

  const open = useCallback(
    (image: ImageRef) => {
      if (!workspaceId) return;
      showInPanel({ workspaceId, agentId, path: image.path, cwd: null }).then(onOpened, (error: unknown) =>
        toast.error(error instanceof Error ? error.message : String(error)),
      );
    },
    [workspaceId, agentId, showInPanel, toast, onOpened],
  );
  return workspaceId ? open : undefined;
}

/** The chat row: thumbnails that open the detail view when pressed. */
export function ImageRowItem({ agentId, item, theme, layout }: PluginTimelineItemProps<ImageRow>) {
  const { images, caption } = item.data;
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const closeLightbox = useCallback(() => setOpenIndex(null), []);
  const openInPanel = useOpenInPanel(agentId, closeLightbox);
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
          />
        ))}
      </View>
      <Text style={{ fontSize: 12, lineHeight: 17, color: theme.colors.foregroundMuted }}>
        {caption ?? (alone ? `${images[0].name} · ${imageFacts(images[0])}` : `${images.length} images`)}
      </Text>
      <Lightbox
        images={images}
        index={openIndex}
        theme={theme}
        compact={layout.compact}
        onIndexChange={setOpenIndex}
        onOpenInPanel={openInPanel}
      />
    </View>
  );
}
