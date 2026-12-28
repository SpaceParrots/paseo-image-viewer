import type { ImageRef } from "../shared/images";
import type { Point, Size } from "./geometry";

/** A numbered mark on an image with what the user has to say about that spot. */
export interface Pin {
  id: number;
  /** Position as a fraction of the image's width and height. */
  at: Point;
  note: string;
}

export function withPin(pins: readonly Pin[], at: Point): Pin[] {
  const id = pins.reduce((highest, pin) => Math.max(highest, pin.id), 0) + 1;
  return [...pins, { id, at, note: "" }];
}

/**
 * The pins as text for the message box. Positions are pixels when the image has a pixel size,
 * and percentages when it does not, as with most SVGs.
 */
export function pinsAsText(path: string, size: Size | null, pins: readonly Pin[]): string {
  const position = ({ at }: Pin) =>
    size
      ? `x ${Math.round(at.x * size.width)}, y ${Math.round(at.y * size.height)}`
      : `${Math.round(at.x * 100)}% from the left, ${Math.round(at.y * 100)}% from the top`;
  const lines = pins.map((pin, index) => {
    const note = pin.note.trim().replace(/\s*\n\s*/g, " ");
    return `${index + 1}. At ${position(pin)}${note ? `: ${note}` : ""}`;
  });
  const facts = size ? ` (${size.width} × ${size.height} px, measured from the top left)` : "";
  return [`Feedback on ${path}${facts}:`, ...lines, ""].join("\n");
}

const REMEMBERED_IMAGES = 50;
const remembered = new Map<string, readonly Pin[]>();
const versionKey = (image: ImageRef) => `${image.path}\n${image.modifiedAt}`;

/** Unsent pins outlive the view they were made in, so closing it by accident loses nothing. */
export function rememberPins(image: ImageRef, pins: readonly Pin[]): void {
  const key = versionKey(image);
  remembered.delete(key);
  if (pins.length === 0) return;
  remembered.set(key, pins);
  for (const oldest of [...remembered.keys()].slice(0, -REMEMBERED_IMAGES)) remembered.delete(oldest);
}

export function recallPins(image: ImageRef): readonly Pin[] {
  return remembered.get(versionKey(image)) ?? [];
}
