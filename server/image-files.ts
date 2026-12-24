import { type FileHandle, open, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  type ImageRef,
  formatBytes,
  imageExtension,
  isImagePath,
} from "../shared/images";
import { matchesImageFormat, readPixelSize } from "./image-format";
import { shrinkPng } from "./png-thumbnail";

/** Enough to reach the size header of every supported format, including JPEGs with large EXIF. */
const HEADER_BYTES = 256 * 1024;

/** Smaller files are sent as they are: scaling them down takes longer than it saves. */
const MIN_BYTES_TO_SHRINK = 512 * 1024;

/** A file the viewer will not show. The message is written for the person or agent who asked. */
export class ImageFileError extends Error {
  override name = "ImageFileError";
}

/**
 * Network shares and Windows device paths. Touching one makes the machine contact another host
 * and authenticate to it, which a line of agent output must never be able to cause.
 */
export function isNetworkPath(path: string): boolean {
  return /^[\\/]{2}/.test(path);
}

function fromFileUrl(url: string): string {
  try {
    return fileURLToPath(url);
  } catch {
    throw new ImageFileError(`Not a local file URL: ${url}`);
  }
}

/** Turns what an agent or a person typed into an absolute path on this host. */
export function resolveImagePath(input: string, cwd: string | null): string {
  const trimmed = input.trim().replace(/^(["'`])(.*)\1$/, "$2");
  const local = /^file:\/\//i.test(trimmed) ? fromFileUrl(trimmed) : trimmed;
  if (isNetworkPath(local)) throw new ImageFileError(`Network paths are not supported: ${local}`);
  if (local === "~" || /^~[\\/]/.test(local)) return resolve(homedir(), local.slice(2));
  if (isAbsolute(local)) return resolve(local);
  if (!cwd) throw new ImageFileError(`Cannot resolve the relative path "${local}" without a working directory.`);
  return resolve(cwd, local);
}

async function readStart(file: FileHandle, length: number): Promise<Buffer> {
  const { bytesRead, buffer } = await file.read(Buffer.alloc(length), 0, length, 0);
  return buffer.subarray(0, bytesRead);
}

/**
 * Opens an image and reads its first `wanted(size)` bytes. Every check runs on the open file, so
 * the bytes returned are the bytes that were checked, even if the path is swapped meanwhile.
 */
async function readChecked(path: string, wanted: (size: number) => number) {
  const extension = imageExtension(path);
  if (!isImagePath(path)) throw new ImageFileError(`Not a supported image type: ${path}`);
  // Checked by path first: opening a pipe or a device could block.
  if (!(await stat(path)).isFile()) throw new ImageFileError(`Not a file: ${path}`);

  const file = await open(path, "r");
  try {
    const stats = await file.stat();
    if (!stats.isFile()) throw new ImageFileError(`Not a file: ${path}`);
    if (stats.size > MAX_IMAGE_BYTES) {
      throw new ImageFileError(
        `${basename(path)} is ${formatBytes(stats.size)}; the viewer shows images up to ${formatBytes(MAX_IMAGE_BYTES)}.`,
      );
    }
    const bytes = await readStart(file, wanted(stats.size));
    if (!matchesImageFormat(bytes, extension)) {
      throw new ImageFileError(`${basename(path)} does not contain ${extension.toUpperCase()} image data.`);
    }
    const size = readPixelSize(bytes, extension);
    const image: ImageRef = {
      path,
      name: basename(path),
      bytes: stats.size,
      modifiedAt: Math.round(stats.mtimeMs),
      width: size?.width ?? null,
      height: size?.height ?? null,
    };
    return { image, bytes };
  } finally {
    await file.close();
  }
}

/** Reports every failure as an `ImageFileError`, so callers can show the message as it is. */
async function asImageFileError<Result>(path: string, run: () => Promise<Result>): Promise<Result> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ImageFileError) throw error;
    throw new ImageFileError(`Cannot read ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Checks that `input` names a real image the viewer can show and describes it. Reads only the
 * file's header. Throws `ImageFileError` for a missing file, a network path, an unsupported
 * extension, a file over the size limit, or content that does not match its extension.
 */
export async function describeImage(input: string, cwd: string | null): Promise<ImageRef> {
  const path = resolveImagePath(input, cwd);
  const { image } = await asImageFileError(path, () => readChecked(path, (size) => Math.min(size, HEADER_BYTES)));
  return image;
}

export interface LoadedImage {
  image: ImageRef;
  mimeType: string;
  base64: string;
}

/** Loads a whole image for display, with the same checks as `describeImage`. `input` must be absolute. */
export async function loadImage(input: string): Promise<LoadedImage> {
  const path = resolveImagePath(input, null);
  const { image, bytes } = await asImageFileError(path, () => readChecked(path, (size) => size));
  return { image, mimeType: IMAGE_MIME_TYPES[imageExtension(path)], base64: bytes.toString("base64") };
}

export interface LoadedThumbnail {
  mimeType: string;
  base64: string;
  /** False when the image was scaled down. */
  original: boolean;
}

/** Loads an image for a preview of `maxEdge` pixels: scaled down if that helps, else the original. */
export async function loadThumbnail(input: string, maxEdge: number): Promise<LoadedThumbnail> {
  const path = resolveImagePath(input, null);
  const { bytes } = await asImageFileError(path, () => readChecked(path, (size) => size));
  const small =
    imageExtension(path) === "png" && bytes.length > MIN_BYTES_TO_SHRINK ? await shrinkPng(bytes, maxEdge) : null;
  const best = small && small.length < bytes.length ? small : bytes;
  return { mimeType: IMAGE_MIME_TYPES[imageExtension(path)], base64: best.toString("base64"), original: best === bytes };
}

/** Two spellings of one file resolve to the same absolute path; keep the first. */
export function uniqueByPath<Image extends ImageRef>(images: readonly Image[]): Image[] {
  const seen = new Set<string>();
  return images.filter((image) => !seen.has(image.path) && seen.add(image.path));
}
