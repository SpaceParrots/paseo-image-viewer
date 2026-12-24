import { Icon } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Text, View } from "react-native";
import type { ImageRef } from "../shared/images";
import { Checkerboard } from "./checkerboard";
import type { Theme } from "./controls";
import { type Size, coveredPart } from "./geometry";
import { type ImageUriState, useImageUri } from "./use-image";
import { onNearScreen } from "./web";

/** Preview sizes in pixels: twice the largest layout size, for high-density screens. */
export const CHAT_PREVIEW_EDGE = 840;
export const TILE_PREVIEW_EDGE = 400;

/**
 * A small view of an image that fills its parent, `box` in size. It loads a scaled-down copy, and
 * only once it is about to be seen. `compact` leaves out the text of an error, for tiny previews.
 */
export function Preview({
  image,
  box,
  maxEdge,
  theme,
  compact = false,
}: {
  image: ImageRef;
  box: Size;
  maxEdge: number;
  theme: Theme;
  compact?: boolean;
}) {
  const ref = useRef<View>(null);
  const [near, setNear] = useState(false);
  useEffect(() => onNearScreen(ref.current, () => setNear(true)), []);

  const loaded = useImageUri(image, { maxEdge, enabled: near });
  const version = `${image.path}:${image.modifiedAt}`;
  const [undisplayable, setUndisplayable] = useState<string | null>(null);
  const state: ImageUriState =
    undisplayable === version
      ? { status: "error", message: "This app cannot display this image format." }
      : loaded;
  const part = coveredPart(image, box);

  return (
    <View
      ref={ref}
      pointerEvents="none"
      style={{ width: "100%", height: "100%", alignItems: "center", justifyContent: "center" }}
    >
      {state.status === "ready" ? (
        <View style={{ width: `${part.width * 100}%`, height: `${part.height * 100}%` }}>
          <Checkerboard path={image.path} />
          <Image
            source={{ uri: state.uri }}
            resizeMode="contain"
            onError={() => setUndisplayable(version)}
            style={{ width: "100%", height: "100%" }}
          />
        </View>
      ) : state.status === "loading" ? (
        <ActivityIndicator size="small" color={theme.colors.foregroundMuted} />
      ) : (
        <View style={{ alignItems: "center", gap: 6, padding: compact ? 0 : 10 }}>
          <Icon name="ImageOff" size={compact ? 14 : 18} color={theme.colors.foregroundMuted} />
          {compact ? null : (
            <Text numberOfLines={3} style={{ fontSize: 11, textAlign: "center", color: theme.colors.foregroundMuted }}>
              {state.message}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}
