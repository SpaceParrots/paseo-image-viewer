import type { PluginHostProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { Image, type LayoutChangeEvent, Pressable, Text, View } from "react-native";
import type { ImageRef } from "../shared/images";
import type { Size } from "./geometry";
import { type Zoom, useZoom } from "./use-zoom";
import { onWheel } from "./web";

type Theme = PluginHostProps["theme"];

const NO_SIZE: Size = { width: 0, height: 0 };

/** Pixel size from the daemon when the header had it, else measured from the loaded image. */
function useNaturalSize(image: ImageRef, uri: string): Size {
  const known = useMemo(
    () => (image.width && image.height ? { width: image.width, height: image.height } : null),
    [image.width, image.height],
  );
  const [measured, setMeasured] = useState<Size>(NO_SIZE);

  useEffect(() => {
    if (known) return;
    let active = true;
    Image.getSize(
      uri,
      (width, height) => {
        if (active) setMeasured({ width, height });
      },
      () => {
        // SVGs without intrinsic size report nothing; fall back to a square that fits the view.
        if (active) setMeasured({ width: 1024, height: 1024 });
      },
    );
    return () => {
      active = false;
    };
  }, [known, uri]);

  return known ?? measured;
}

function ZoomButton({
  icon,
  label,
  theme,
  onPress,
}: {
  icon: string;
  label: string;
  theme: Theme;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ padding: 8, borderRadius: 6 }}
    >
      <Icon name={icon} size={16} color={theme.colors.foreground} />
    </Pressable>
  );
}

function ZoomControls({ zoom, theme }: { zoom: Zoom; theme: Theme }) {
  return (
    <View
      style={{
        position: "absolute",
        bottom: 12,
        alignSelf: "center",
        flexDirection: "row",
        alignItems: "center",
        gap: 2,
        paddingHorizontal: 6,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <ZoomButton icon="ZoomOut" label="Zoom out" theme={theme} onPress={zoom.zoomOut} />
      <Text
        style={{
          minWidth: 44,
          textAlign: "center",
          fontSize: 12,
          fontVariant: ["tabular-nums"],
          color: theme.colors.foregroundMuted,
        }}
      >
        {Math.round(zoom.scale * 100)}%
      </Text>
      <ZoomButton icon="ZoomIn" label="Zoom in" theme={theme} onPress={zoom.zoomIn} />
      <ZoomButton icon="Maximize" label="Fit to view" theme={theme} onPress={zoom.fit} />
      <ZoomButton icon="Scan" label="Actual size" theme={theme} onPress={zoom.actualSize} />
    </View>
  );
}

/**
 * Shows one loaded image, fitted to the space it gets. Zoom with the buttons, the mouse wheel or
 * a double tap; drag to pan once the image is larger than the view.
 */
export function ZoomableImage({
  image,
  uri,
  theme,
  onError,
}: {
  image: ImageRef;
  uri: string;
  theme: Theme;
  /** Called when the platform cannot decode the image, as with SVG on iOS and Android. */
  onError: () => void;
}) {
  const natural = useNaturalSize(image, uri);
  const [container, setContainer] = useState<Size>(NO_SIZE);
  const zoom = useZoom(natural, container);
  const viewRef = useRef<View>(null);

  // One listener for the life of the view; it reads the current zoom through the ref.
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  useEffect(
    () => onWheel(viewRef.current, (direction) => (direction < 0 ? zoomRef.current.zoomIn() : zoomRef.current.zoomOut())),
    [],
  );

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setContainer((current) => (current.width === width && current.height === height ? current : { width, height }));
  };

  const measured = natural.width > 0 && container.width > 0;
  return (
    <View style={{ flex: 1 }}>
      <View
        ref={viewRef}
        onLayout={handleLayout}
        {...zoom.panHandlers}
        style={{ flex: 1, overflow: "hidden", alignItems: "center", justifyContent: "center" }}
      >
        {measured ? (
          <Image
            source={{ uri }}
            accessibilityLabel={image.name}
            resizeMode="contain"
            onError={onError}
            style={{
              width: natural.width * zoom.scale,
              height: natural.height * zoom.scale,
              transform: [{ translateX: zoom.offset.x }, { translateY: zoom.offset.y }],
            }}
          />
        ) : null}
      </View>
      <ZoomControls zoom={zoom} theme={theme} />
    </View>
  );
}
