import { useCallback, useMemo, useRef, useState } from "react";
import { type GestureResponderHandlers, PanResponder } from "react-native";
import { type Offset, type Size, clampOffset, fitScale } from "./geometry";

const MAX_SCALE = 8;
const ZOOM_STEP = 1.25;
const DOUBLE_TAP_MS = 300;
/** A touch that moves less than this many pixels counts as a tap, not a drag. */
const TAP_SLOP = 4;
const CENTERED: Offset = { x: 0, y: 0 };

export interface Zoom {
  /** Current scale; 1 shows one image pixel per layout pixel. */
  scale: number;
  offset: Offset;
  /** True while the image is scaled to fit the container. */
  fitted: boolean;
  zoomIn(): void;
  zoomOut(): void;
  fit(): void;
  actualSize(): void;
  /** Spread onto the container view: drag to pan, double tap to switch between fit and 100%. */
  panHandlers: GestureResponderHandlers;
}

/**
 * Zoom and pan state for one image inside one container. With `zoom` unset the image follows the
 * container ("fit"); a number pins the scale until the user returns to fit.
 */
export function useZoom(image: Size, container: Size): Zoom {
  const [zoom, setZoom] = useState<number | null>(null);
  const [offset, setOffset] = useState<Offset>(CENTERED);

  const fitted = fitScale(image, container);
  const scale = zoom ?? fitted;

  const zoomTo = useCallback(
    (next: number) => {
      const bounded = Math.min(MAX_SCALE, next);
      if (bounded <= fitted) {
        setZoom(null);
        setOffset(CENTERED);
        return;
      }
      setZoom(bounded);
      setOffset((current) => clampOffset(current, image, container, bounded));
    },
    [fitted, image, container],
  );

  const fit = useCallback(() => zoomTo(0), [zoomTo]);
  const actualSize = useCallback(() => zoomTo(1), [zoomTo]);
  const zoomIn = useCallback(() => zoomTo(scale * ZOOM_STEP), [zoomTo, scale]);
  const zoomOut = useCallback(() => zoomTo(scale / ZOOM_STEP), [zoomTo, scale]);

  // The responder is created once; it reads what the latest render knows through this ref.
  const latest = useRef({ image, container, scale, offset, fitted: zoom === null, fit, actualSize, zoomTo });
  latest.current = { image, container, scale, offset, fitted: zoom === null, fit, actualSize, zoomTo };
  const dragStart = useRef<Offset>(CENTERED);
  const lastTapAt = useRef(0);

  const panHandlers = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          dragStart.current = latest.current.offset;
        },
        onPanResponderMove: (_event, gesture) => {
          const { image, container, scale } = latest.current;
          const dragged = { x: dragStart.current.x + gesture.dx, y: dragStart.current.y + gesture.dy };
          setOffset(clampOffset(dragged, image, container, scale));
        },
        onPanResponderRelease: (_event, gesture) => {
          if (Math.abs(gesture.dx) > TAP_SLOP || Math.abs(gesture.dy) > TAP_SLOP) return;
          const now = Date.now();
          const isDoubleTap = now - lastTapAt.current < DOUBLE_TAP_MS;
          lastTapAt.current = isDoubleTap ? 0 : now;
          if (!isDoubleTap) return;
          const { fitted, scale, fit, actualSize, zoomTo } = latest.current;
          if (!fitted) fit();
          else if (scale < 1) actualSize();
          else zoomTo(2);
        },
      }).panHandlers,
    [],
  );

  return { scale, offset, fitted: zoom === null, zoomIn, zoomOut, fit, actualSize, panHandlers };
}
