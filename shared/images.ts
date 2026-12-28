import { z } from "zod";

/** Extension (lower case, no dot) to MIME type, for every format the viewer shows. */
export const IMAGE_MIME_TYPES: Readonly<Record<string, string>> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
};

export const IMAGE_EXTENSIONS: readonly string[] = Object.keys(IMAGE_MIME_TYPES);

/** Larger files are refused: they travel to the app as one base64 string. */
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

/** One image file on the daemon's disk. This is what chat rows and the side panel carry around. */
export const imageRefSchema = z.object({
  /** Absolute path on the daemon host. */
  path: z.string().min(1),
  name: z.string().min(1),
  bytes: z.number().int().nonnegative(),
  /** Modification time in milliseconds. Part of every cache key, so an edited file reloads. */
  modifiedAt: z.number().nonnegative(),
  /** Pixel size from the file header; null when the format does not expose it cheaply. */
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
});
export type ImageRef = z.infer<typeof imageRefSchema>;

/** An image of a chat row. Its own caption is what tells several options apart. */
const rowImageSchema = imageRefSchema.extend({ caption: z.string().nullish() });
export type RowImage = z.infer<typeof rowImageSchema>;

/**
 * Timeline row contract. Rows of earlier releases stay in the chats, so new fields are optional;
 * bump `IMAGE_ROW_VERSION` only for a change that old rows do not satisfy.
 */
export const IMAGE_ROW_KIND = "image-row";
export const IMAGE_ROW_VERSION = 1;
export const imageRowSchema = z.object({
  images: z.array(rowImageSchema).min(1),
  caption: z.string().nullable(),
  /** `tool`: the agent called `show_image` or `show_images`. `detected`: found in the turn that just ended. */
  source: z.enum(["tool", "detected"]),
});
export type ImageRow = z.infer<typeof imageRowSchema>;

/** The extension of a path, lower case and without the dot; empty when there is none. */
export function imageExtension(path: string): string {
  const name = path.slice(Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1);
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase();
}

export function isImagePath(path: string): boolean {
  return Object.hasOwn(IMAGE_MIME_TYPES, imageExtension(path));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
