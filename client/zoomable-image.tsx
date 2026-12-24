import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { Image, type LayoutChangeEvent, View } from "react-native";
import type { ImageRef } from "../shared/images";
import { Checkerboard } from "./checkerboard";
import type { Theme } from "./controls";
import type { Point, Size } from "./geometry";
import { StageToolbar } from "./stage-toolbar";
import { useNaturalSize } from "./use-natural-size";
import { type Zoom, type ZoomGestures, useZoom } from "./use-zoom";
import { onWheel } from "./web";

const NO_SIZE: Size = { width: 0, height: 0 };

/** The size a view was laid out with; give `onLayout` to that view. */
export function useLayoutSize() {
  const [size, setSize] = useState<Size>(NO_SIZE);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((current) => (current.width === width && current.height === height ? current : { width, height }));
  };
  return { size, onLayout };
}

/** Zooms with the mouse wheel over the view that `ref` holds. */
export function useWheelZoom(ref: RefObject<View | null>, zoom: Zoom): void {
  // One listener for the life of the view; it reads the current zoom through the ref.
  const latest = useRef(zoom);
  latest.current = zoom;
  useEffect(
    () => onWheel(ref.current, (direction) => (direction < 0 ? latest.current.zoomIn() : latest.current.zoomOut())),
    [ref],
  );
}

export interface ZoomableImageProps extends ZoomGestures {
  image: ImageRef;
  uri: string;
  theme: Theme;
  /** Called when the platform cannot decode the image, as with SVG on iOS and Android. */
  onError: () => void;
  /** More buttons for the bar at the bottom. */
  tools?: ReactNode;
  /** Drawn over the image; receives where a point given as a fraction of the image is on screen. */
  renderOverlay?: (locate: (at: Point) => Point) => ReactNode;
}

/**
 * Shows one loaded image, fitted to the space it gets. Zoom with the buttons, the mouse wheel, a
 * pinch or a double tap; drag to pan once the image is larger than the view.
 */
export function ZoomableImage({
  image,
  uri,
  theme,
  onError,
  tools,
  renderOverlay,
  onSwipe,
  onTapImage,
}: ZoomableImageProps) {
  const natural = useNaturalSize(image, uri).size;
  const { size: container, onLayout } = useLayoutSize();
  const zoom = useZoom(natural, container, { onSwipe, onTapImage });
  const viewRef = useRef<View>(null);
  useWheelZoom(viewRef, zoom);

  const drawn = { width: natural.width * zoom.scale, height: natural.height * zoom.scale };
  const locate = (at: Point): Point => ({
    x: container.width / 2 + zoom.offset.x + (at.x - 0.5) * drawn.width,
    y: container.height / 2 + zoom.offset.y + (at.y - 0.5) * drawn.height,
  });
  const measured = natural.width > 0 && container.width > 0;

  return (
    <View style={{ flex: 1 }}>
      <View
        ref={viewRef}
        onLayout={onLayout}
        {...zoom.panHandlers}
        style={{ flex: 1, overflow: "hidden", alignItems: "center", justifyContent: "center" }}
      >
        {measured ? (
          <View
            pointerEvents="none"
            style={{
              ...drawn,
              flexShrink: 0,
              transform: [{ translateX: zoom.offset.x }, { translateY: zoom.offset.y }],
            }}
          >
            <Checkerboard path={image.path} />
            <Image
              source={{ uri }}
              accessibilityLabel={image.name}
              resizeMode="contain"
              onError={onError}
              style={{ width: "100%", height: "100%" }}
            />
          </View>
        ) : null}
        {measured && renderOverlay ? (
          <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
            {renderOverlay(locate)}
          </View>
        ) : null}
      </View>
      <StageToolbar zoom={zoom} theme={theme}>
        {tools}
      </StageToolbar>
    </View>
  );
}
