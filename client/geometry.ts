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
