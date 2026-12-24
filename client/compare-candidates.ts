import type { ImageRef } from "../shared/images";

/** Something the image on display can be compared with. */
export interface CompareCandidate {
  id: string;
  label: string;
  image: ImageRef;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** "Version of 14:32", with the date once it is more than a day old. */
export function versionLabel(modifiedAt: number, now = Date.now()): string {
  const time: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", second: "2-digit" };
  const day: Intl.DateTimeFormatOptions = now - modifiedAt > DAY_MS ? { day: "numeric", month: "short" } : {};
  return `Version of ${new Date(modifiedAt).toLocaleString(undefined, { ...day, ...time })}`;
}

/**
 * What to compare an image with, best guess first: its own earlier versions, then the images
 * around it, starting with the one before it.
 */
export function compareCandidates(
  image: ImageRef,
  versions: readonly ImageRef[],
  neighbours: readonly ImageRef[],
): CompareCandidate[] {
  const index = neighbours.findIndex((entry) => entry.path === image.path);
  const others = [...neighbours.slice(0, Math.max(index, 0)).reverse(), ...neighbours.slice(index + 1)];
  return [
    ...versions.map((version) => ({ id: version.path, label: versionLabel(version.modifiedAt), image: version })),
    ...others.map((other) => ({ id: other.path, label: other.name, image: other })),
  ];
}
