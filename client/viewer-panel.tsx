import { type PluginHostProps, type PluginWorkspacePanelProps, useSubscription } from "@getpaseo/plugin/client";
import { Icon, ScrollView, copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import type { ImageRef } from "../shared/images";
import { type ViewerState, viewerStateSubscription } from "../shared/rpc";
import { ImageStage, StageMessage, imageFacts } from "./image-stage";
import { useImageUri } from "./use-image";

type Theme = PluginHostProps["theme"];

const EMPTY_HINT =
  "No image yet. Ask the agent to open an image in the side panel, click an image in the chat, or run /image <path>.";

const STRIP_TILE = 52;
/** Each tile loads its image in full, so the strip shows the most recent ones only. */
const STRIP_LIMIT = 12;

function StripTile({
  image,
  selected,
  theme,
  onPress,
}: {
  image: ImageRef;
  selected: boolean;
  theme: Theme;
  onPress: () => void;
}) {
  const state = useImageUri(image);
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={`Show ${image.name}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        width: STRIP_TILE,
        height: STRIP_TILE,
        overflow: "hidden",
        borderRadius: 8,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? theme.colors.accent : theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      {state.status === "ready" ? (
        <Image source={{ uri: state.uri }} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
      ) : null}
    </Pressable>
  );
}

function PanelHeader({ image, theme }: { image: ImageRef; theme: Theme }) {
  const toast = useToast();
  const copyPath = () =>
    copyText(image.path).then(
      () => toast.show("Path copied"),
      () => toast.error("Could not copy the path"),
    );
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: theme.colors.foreground }}>
          {image.name}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 11, color: theme.colors.foregroundMuted }}>
          {imageFacts(image)}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Copy file path"
        onPress={copyPath}
        style={{ padding: 7, borderRadius: 6 }}
      >
        <Icon name="Copy" size={15} color={theme.colors.foregroundMuted} />
      </Pressable>
    </View>
  );
}

/**
 * The side panel: the workspace's current image, zoomable, above a strip of the images shown
 * before it. The daemon decides which image is current; picking one from the strip only changes
 * this panel, until the next image arrives.
 */
export function ViewerPanel({ workspaceId, theme }: PluginWorkspacePanelProps) {
  const [state, setState] = useState<ViewerState | null>(null);
  const subscription = useSubscription(viewerStateSubscription, { workspaceId }, setState);
  const [pickedPath, setPickedPath] = useState<string | null>(null);

  // Whatever the daemon shows next takes over from an image picked by hand.
  const revision = state?.revision ?? 0;
  useEffect(() => setPickedPath(null), [revision]);
  const current = state?.images.find((image) => image.path === state.currentPath) ?? null;

  if (subscription.status === "error") {
    return <StageMessage text={subscription.error.message} theme={theme} danger />;
  }
  const image = state?.images.find((entry) => entry.path === pickedPath) ?? current;
  if (!state || !image) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
        <StageMessage text={state ? EMPTY_HINT : "Loading…"} theme={theme} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
      <PanelHeader image={image} theme={theme} />
      <ImageStage image={image} theme={theme} />
      {state.images.length > 1 ? (
        <View style={{ borderTopWidth: 1, borderTopColor: theme.colors.border }}>
          <ScrollView horizontal contentContainerStyle={{ gap: 6, padding: 8 }}>
            {state.images.slice(0, STRIP_LIMIT).map((entry) => (
              <StripTile
                key={entry.path}
                image={entry}
                selected={entry.path === image.path}
                theme={theme}
                onPress={() => setPickedPath(entry.path)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
