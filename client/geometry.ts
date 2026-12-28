import type { ImageRef } from "../shared/images";

export interface Size {
  width: number;
  height: number;
}

export interface Offset {
  x: number;
  y: number;
}

/** The box a lone image may fill in the chat, and the tile size when a row holds several. */
const SINGLE_MAX: Size = { width: 420, height: 320 };
const TILE_HEIGHT = 148;
const TILE_WIDTH_RANGE = { min: 96, max: 264 };
/** Used until the real proportions are known (SVG, AVIF). */
const FALLBACK_ASPECT = 4 / 3;

/** The largest scale, up to 100%, at which the whole image fits into the container. */
export function fitScale(image: Size, container: Size): number {
  if (image.width === 0 || image.height === 0) return 1;
  return Math.min(container.width / image.width, container.height / image.height, 1);
}

function clamp(value: number, limit: number): number {
  return limit <= 0 ? 0 : Math.max(-limit, Math.min(limit, value));
}

/** Keeps a scaled image from being dragged further than its own overflow. */
export function clampOffset(offset: Offset, image: Size, container: Size, scale: number): Offset {
  return {
    x: clamp(offset.x, (image.width * scale - container.width) / 2),
    y: clamp(offset.y, (image.height * scale - container.height) / 2),
  };
}

/** The offset that keeps the image point under `focus` in place when the scale changes by `ratio`. */
export function zoomAround(offset: Offset, focus: Offset, ratio: number): Offset {
  return { x: focus.x - (focus.x - offset.x) * ratio, y: focus.y - (focus.y - offset.y) * ratio };
}

/**
 * Two panes side by side share one zoom. For a point given from the middle of the left pane, this
 * is where it lies from the middle of the pane it is in.
 */
export function focusInPane(focus: Offset, paneWidth: number): Offset {
  return focus.x > paneWidth / 2 ? { x: focus.x - paneWidth, y: focus.y } : focus;
}

/** The image pixel under a point of the container, or null when the point is beside the image. */
export function toImagePoint(point: Point, image: Size, container: Size, scale: number, offset: Offset): Point | null {
  const x = (point.x - container.width / 2 - offset.x) / scale + image.width / 2;
  const y = (point.y - container.height / 2 - offset.y) / scale + image.height / 2;
  return x >= 0 && y >= 0 && x <= image.width && y <= image.height ? { x, y } : null;
}

const SWIPE_MIN_DISTANCE = 50;

/** Which way a finished drag turns the page: 1 for the next image, -1 for the previous, 0 for neither. */
export function swipeDirection(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_MIN_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}

/** The part of a box that an image covers when it is fitted into it, as fractions of the box. */
export function coveredPart(image: Pick<ImageRef, "width" | "height">, box: Size): Size {
  if (!image.width || !image.height || !box.width || !box.height) return { width: 1, height: 1 };
  const ratio = image.width / image.height / (box.width / box.height);
  return ratio > 1 ? { width: 1, height: 1 / ratio } : { width: ratio, height: 1 };
}

/** How many tiles of at least `minWidth` fit side by side, and how wide each is then. */
export function gridColumns(available: number, minWidth: number, gap: number): { columns: number; width: number } {
  const columns = Math.max(1, Math.floor((available + gap) / (minWidth + gap)));
  return { columns, width: Math.max(0, Math.floor((available - gap * (columns - 1)) / columns)) };
}

/** How large a thumbnail is drawn in the chat. A lone image is never drawn larger than it is. */
export function thumbnailSize(image: Pick<ImageRef, "width" | "height">, alone: boolean): Size {
  const aspect = image.width && image.height ? image.width / image.height : FALLBACK_ASPECT;
  if (!alone) {
    const width = Math.round(TILE_HEIGHT * aspect);
    return {
      width: Math.max(TILE_WIDTH_RANGE.min, Math.min(TILE_WIDTH_RANGE.max, width)),
      height: TILE_HEIGHT,
    };
  }
  const width = Math.min(SINGLE_MAX.width, SINGLE_MAX.height * aspect, image.width ?? Infinity);
  return { width: Math.round(width), height: Math.round(width / aspect) };
}

export type Point = Offset;

/** Space kept between a popup and the edge of the window. */
const WINDOW_MARGIN = 8;

/** Where a popup of `size` goes so that it opens at `anchor` but stays inside the window. */
export function placeInWindow(anchor: Point, size: Size, window: Size): Point {
  const fit = (start: number, length: number, available: number) =>
    Math.max(WINDOW_MARGIN, Math.min(start, available - length - WINDOW_MARGIN));
  return { x: fit(anchor.x, size.width, window.width), y: fit(anchor.y, size.height, window.height) };
}
