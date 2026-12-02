import type { PluginHostProps } from "@getpaseo/plugin/client";
import { useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { type ImageRef, formatBytes } from "../shared/images";
import { useImageUri } from "./use-image";
import { ZoomableImage } from "./zoomable-image";

type Theme = PluginHostProps["theme"];

/** "1080 × 1350 · 1.2 MB", or only the file size when the pixel size is unknown. */
export function imageFacts(image: ImageRef): string {
  const size = formatBytes(image.bytes);
  return image.width && image.height ? `${image.width} × ${image.height} · ${size}` : size;
}

export function StageMessage({ text, theme, danger = false }: { text: string; theme: Theme; danger?: boolean }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
      <Text
        style={{
          maxWidth: 360,
          textAlign: "center",
          fontSize: 13,
          lineHeight: 19,
          color: danger ? theme.colors.statusDanger : theme.colors.foregroundMuted,
        }}
      >
        {text}
      </Text>
    </View>
  );
}

/** The large view of one image: loads it, then hands it to the zoomable view. */
export function ImageStage({ image, theme }: { image: ImageRef; theme: Theme }) {
  const state = useImageUri(image);
  const version = `${image.path}:${image.modifiedAt}`;
  const [undisplayable, setUndisplayable] = useState<string | null>(null);
  if (undisplayable === version) {
    return <StageMessage text={`This app cannot display ${image.name}.`} theme={theme} danger />;
  }
  if (state.status === "error") return <StageMessage text={state.message} theme={theme} danger />;
  if (state.status === "loading") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={theme.colors.foregroundMuted} />
      </View>
    );
  }
  // Keyed by file version so zoom and pan start fresh for every image.
  return (
    <ZoomableImage
      key={version}
      image={image}
      uri={state.uri}
      theme={theme}
      onError={() => setUndisplayable(version)}
    />
  );
}
