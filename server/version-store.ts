import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, mkdir, readdir, rename, rm, stat, utimes } from "node:fs/promises";
import { basename, join } from "node:path";
import { type ImageRef, imageExtension } from "../shared/images";
import { describeImage } from "./image-files";

/** Versions kept of one file, counting the one on disk now. */
export const VERSIONS_PER_FILE = 6;
/** Versions of all files together; beyond this the oldest ones go first. */
export const MAX_VERSION_BYTES = 500 * 1024 * 1024;

/** A kept copy: which file it belongs to, by folder name, and when that file was written. */
interface Copy {
  folder: string;
  file: string;
  modifiedAt: number;
}

function folderName(path: string): string {
  return createHash("sha256").update(path).digest("hex").slice(0, 32);
}

function copyName(image: ImageRef): string {
  return `${image.modifiedAt}.${imageExtension(image.path)}`;
}

/** Newest first. Leaves out unfinished copies and anything this module did not write. */
async function copiesIn(root: string, folder: string): Promise<Copy[]> {
  const files = await readdir(join(root, folder)).catch(() => []);
  return files
    .filter((file) => /^\d+\.[a-z]+$/.test(file))
    .map((file) => ({ folder, file, modifiedAt: Number.parseInt(file, 10) }))
    .sort((a, b) => b.modifiedAt - a.modifiedAt);
}

/** Two chats can list one file, and one of them may still have it as it was before a change. */
function latestPerPath(images: readonly ImageRef[]): ImageRef[] {
  const latest = new Map<string, ImageRef>();
  for (const image of images) {
    const known = latest.get(image.path);
    if (!known || image.modifiedAt > known.modifiedAt) latest.set(image.path, image);
  }
  return [...latest.values()];
}

/** The newest images that fit into `maxBytes` together. */
function affordable(images: readonly ImageRef[], maxBytes: number): ImageRef[] {
  let total = 0;
  return [...images]
    .sort((a, b) => b.modifiedAt - a.modifiedAt)
    .filter((image) => {
      total += image.bytes;
      return total <= maxBytes;
    });
}

/**
 * Copies of the images in the galleries, so that an image an agent overwrites can still be
 * compared with what it was. The folder is the only record: one sub-folder per file path, one
 * copy per modification time.
 */
export interface VersionStore {
  /** Keeps a copy of each of these images and drops the copies of every other file. */
  sync(images: readonly ImageRef[]): Promise<void>;
  /** Earlier versions of a file, newest first, without the one that is on disk now. */
  list(current: ImageRef): Promise<ImageRef[]>;
  /** Takes a file's versions along when it is renamed. */
  rename(oldPath: string, newPath: string): Promise<void>;
}

export function createVersionStore(root: string, maxBytes = MAX_VERSION_BYTES): VersionStore {
  let queue: Promise<unknown> = Promise.resolve();
  /** The sync at the end of the queue, while it has not started. */
  let waiting: { images: readonly ImageRef[]; done: Promise<void> } | null = null;
  /** One job at a time: a clean-up must not meet a half-finished copy. */
  function enqueue<Result>(job: () => Promise<Result>): Promise<Result> {
    waiting = null;
    const result = queue.then(job);
    queue = result.catch(() => {});
    return result;
  }

  const isOnDisk = async (image: ImageRef) => Math.round((await stat(image.path)).mtimeMs) === image.modifiedAt;

  async function keep(image: ImageRef): Promise<void> {
    const folder = join(root, folderName(image.path));
    const target = join(folder, copyName(image));
    if (await stat(target).then(() => true, () => false)) return;
    // Written again since it was described: that is another version, which gets its own turn.
    if (!(await isOnDisk(image))) return;
    await mkdir(folder, { recursive: true });
    const draft = join(folder, `${randomUUID()}.tmp`);
    try {
      await copyFile(image.path, draft, constants.COPYFILE_FICLONE);
      // Asked again, because the copy may have caught the file while it was being replaced.
      if (!(await isOnDisk(image))) return;
      await utimes(draft, image.modifiedAt / 1000, image.modifiedAt / 1000);
      await rename(draft, target);
    } finally {
      await rm(draft, { force: true });
    }
  }

  async function prune(images: readonly ImageRef[]): Promise<void> {
    const wanted = new Map(images.map((image) => [folderName(image.path), copyName(image)]));
    const isCurrent = (copy: Copy) => wanted.get(copy.folder) === copy.file;
    const kept: Copy[] = [];
    for (const folder of await readdir(root)) {
      if (!wanted.has(folder)) {
        await rm(join(root, folder), { recursive: true, force: true });
        continue;
      }
      const copies = await copiesIn(root, folder);
      kept.push(...copies.slice(0, VERSIONS_PER_FILE));
      for (const copy of copies.slice(VERSIONS_PER_FILE)) await rm(join(root, folder, copy.file), { force: true });
    }
    let total = 0;
    // Copies of the current files come first, or each clean-up would undo what `keep` just did.
    const byWorth = kept.sort(
      (a, b) => Number(isCurrent(b)) - Number(isCurrent(a)) || b.modifiedAt - a.modifiedAt,
    );
    for (const copy of byWorth) {
      const file = join(root, copy.folder, copy.file);
      total += (await stat(file)).size;
      if (total > maxBytes) await rm(file, { force: true });
    }
  }

  return {
    sync(images) {
      // Changes come in bursts, and only the latest state counts.
      if (waiting) {
        waiting.images = images;
        return waiting.done;
      }
      const turn = { images, done: Promise.resolve() };
      turn.done = enqueue(async () => {
        if (waiting === turn) waiting = null;
        const latest = latestPerPath(turn.images);
        await mkdir(root, { recursive: true });
        for (const image of affordable(latest, maxBytes)) {
          await keep(image).catch((error: unknown) => {
            // One file that vanished or is locked must not cost the others their copies.
            console.error(`[image-viewer] could not keep a version of ${image.path}:`, error);
          });
        }
        await prune(latest);
      });
      waiting = turn;
      return turn.done;
    },

    list: (current) =>
      enqueue(async () => {
        const copies = await copiesIn(root, folderName(current.path));
        const described = await Promise.allSettled(
          copies
            .filter((copy) => copy.file !== copyName(current))
            .map((copy) => describeImage(join(root, copy.folder, copy.file), null)),
        );
        return described.flatMap((result) =>
          result.status === "fulfilled" ? [{ ...result.value, name: basename(current.path) }] : [],
        );
      }),

    rename: (oldPath, newPath) =>
      enqueue(async () => {
        const source = join(root, folderName(oldPath));
        if (oldPath === newPath || !(await stat(source).then(() => true, () => false))) return;
        const target = join(root, folderName(newPath));
        await rm(target, { recursive: true, force: true });
        await rename(source, target);
      }),
  };
}
