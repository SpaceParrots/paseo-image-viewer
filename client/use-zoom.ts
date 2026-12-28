import { useCallback, useMemo, useRef, useState } from "react";
import { type GestureResponderEvent, type GestureResponderHandlers, PanResponder } from "react-native";
import { type Offset, type Point, type Size, clampOffset, fitScale, focusInPane, swipeDirection, toImagePoint, zoomAround } from "./geometry";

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
  /**
   * Spread onto the container view: drag to pan, pinch to zoom, double tap to switch between fit
   * and 100%. The view's children must not take touches, or tap positions would be theirs.
   */
  panHandlers: GestureResponderHandlers;
}

export interface ZoomGestures {
  /** A sideways swipe over the fitted image: 1 asks for the next image, -1 for the previous. */
  onSwipe?: (direction: -1 | 1) => void;
  /** A tap on the image, in image pixels. While this is set, a double tap does not zoom. */
  onTapImage?: (point: Point) => void;
}

interface Pinch {
  distance: number;
  /** The point between the fingers, from the centre of the container. */
  focus: Offset;
}

/** Null unless exactly two fingers are down. `origin` is the container's corner on the page. */
function readPinch(event: GestureResponderEvent, origin: Point, container: Size): Pinch | null {
  const { touches } = event.nativeEvent;
  if (touches?.length !== 2) return null;
  const [a, b] = touches;
  return {
    distance: Math.max(1, Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)),
    focus: {
      x: (a.pageX + b.pageX) / 2 - origin.x - container.width / 2,
      y: (a.pageY + b.pageY) / 2 - origin.y - container.height / 2,
    },
  };
}

/**
 * Zoom and pan state for one image inside one container. With `zoom` unset the image follows the
 * container ("fit"); a number pins the scale until the user returns to fit.
 */
export function useZoom(image: Size, container: Size, gestures: ZoomGestures = {}): Zoom {
  const [zoom, setZoom] = useState<number | null>(null);
  const [offset, setOffset] = useState<Offset>(CENTERED);

  const fitted = fitScale(image, container);
  const scale = zoom ?? fitted;

  const zoomTo = useCallback(
    (next: number, moved?: Offset) => {
      const bounded = Math.min(MAX_SCALE, next);
      if (bounded <= fitted) {
        setZoom(null);
        setOffset(CENTERED);
        return;
      }
      setZoom(bounded);
      setOffset((current) => clampOffset(moved ?? current, image, container, bounded));
    },
    [fitted, image, container],
  );

  const fit = useCallback(() => zoomTo(0), [zoomTo]);
  const actualSize = useCallback(() => zoomTo(1), [zoomTo]);
  const zoomIn = useCallback(() => zoomTo(scale * ZOOM_STEP), [zoomTo, scale]);
  const zoomOut = useCallback(() => zoomTo(scale / ZOOM_STEP), [zoomTo, scale]);

  // The responder is created once; it reads what the latest render knows through this ref.
  const now = { image, container, scale, offset, fitted: zoom === null, fit, actualSize, zoomTo, gestures };
  const latest = useRef(now);
  latest.current = now;

  const panHandlers = useMemo(() => {
    let origin: Point = CENTERED;
    let lastTapAt = 0;
    /** Where the drag began: the image's offset, and how far the gesture had come by then. */
    let drag = { offset: CENTERED, dx: 0, dy: 0 };
    let pinch: (Pinch & { scale: number; offset: Offset }) | null = null;
    /** After a pinch the last finger to leave must not count as a tap or a swipe. */
    let pinched = false;

    const release = (event: GestureResponderEvent, dx: number, dy: number) => {
      const { image, container, scale, offset, fitted, fit, actualSize, zoomTo, gestures } = latest.current;
      if (pinched) return;
      if (Math.abs(dx) > TAP_SLOP || Math.abs(dy) > TAP_SLOP) {
        if (!fitted) return;
        setOffset(CENTERED);
        const direction = swipeDirection(dx, dy);
        if (direction !== 0) gestures.onSwipe?.(direction);
        return;
      }
      if (gestures.onTapImage) {
        const { locationX, locationY } = event.nativeEvent;
        const point = toImagePoint({ x: locationX, y: locationY }, image, container, scale, offset);
        if (point) gestures.onTapImage(point);
        return;
      }
      const time = Date.now();
      const isDoubleTap = time - lastTapAt < DOUBLE_TAP_MS;
      lastTapAt = isDoubleTap ? 0 : time;
      if (!isDoubleTap) return;
      if (!fitted) fit();
      else if (scale < 1) actualSize();
      else zoomTo(2);
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      // A list or a sheet around the view must not take over a drag that has begun here.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        const { pageX, pageY, locationX, locationY } = event.nativeEvent;
        origin = { x: pageX - locationX, y: pageY - locationY };
        drag = { offset: latest.current.offset, dx: 0, dy: 0 };
        pinch = null;
        pinched = false;
      },
      onPanResponderMove: (event, { dx, dy }) => {
        const { image, container, scale, offset, fitted, zoomTo, gestures } = latest.current;
        const fingers = readPinch(event, origin, container);
        if (fingers) {
          pinched = true;
          pinch ??= { ...fingers, scale, offset };
          const next = Math.min(MAX_SCALE, (pinch.scale * fingers.distance) / pinch.distance);
          const zoomed = zoomAround(pinch.offset, focusInPane(pinch.focus, container.width), next / pinch.scale);
          zoomTo(next, {
            x: zoomed.x + fingers.focus.x - pinch.focus.x,
            y: zoomed.y + fingers.focus.y - pinch.focus.y,
          });
          return;
        }
        if (pinch) {
          // One finger was lifted: the other one goes on dragging from here.
          pinch = null;
          drag = { offset, dx, dy };
        }
        if (fitted) {
          // The image follows the finger, to show that it can be swiped away.
          if (gestures.onSwipe && !pinched && Math.abs(dx) > Math.abs(dy)) setOffset({ x: dx, y: 0 });
          return;
        }
        const dragged = { x: drag.offset.x + dx - drag.dx, y: drag.offset.y + dy - drag.dy };
        setOffset(clampOffset(dragged, image, container, scale));
      },
      onPanResponderRelease: (event, { dx, dy }) => release(event, dx, dy),
      onPanResponderTerminate: () => {
        if (latest.current.fitted) setOffset(CENTERED);
      },
    }).panHandlers;
  }, []);

  return { scale, offset, fitted: zoom === null, zoomIn, zoomOut, fit, actualSize, panHandlers };
}
