import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { z } from "zod";

/** Gallery contents as saved: the workspace and the image paths of each session, by agent ID. */
export type SavedGalleries = Record<string, { workspaceId: string; paths: string[] }>;

const savedGalleriesSchema = z.record(
  z.string(),
  z.object({ workspaceId: z.string(), paths: z.array(z.string()) }),
);

function dataFolder(env: NodeJS.ProcessEnv): string {
  return join(env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "paseo-image-viewer");
}

/** Where the galleries are saved: inside the Paseo home, next to Paseo's own data. */
export function galleryFilePath(env: NodeJS.ProcessEnv = process.env): string {
  return join(dataFolder(env), "galleries.json");
}

/** Where earlier versions of the gallery images are kept. */
export function versionsFolder(env: NodeJS.ProcessEnv = process.env): string {
  return join(dataFolder(env), "versions");
}

/** Reads the saved galleries. A missing or damaged file is an empty start, not an error. */
export async function readGalleries(file: string): Promise<SavedGalleries> {
  try {
    const parsed = savedGalleriesSchema.safeParse(JSON.parse(await readFile(file, "utf8")));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

async function writeGalleries(file: string, galleries: SavedGalleries): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  // Written beside the target and moved into place, so a crash never leaves half a file.
  const draft = `${file}.tmp`;
  await writeFile(draft, `${JSON.stringify(galleries, null, 2)}\n`, "utf8");
  await rename(draft, file);
}

export interface GalleryWriter {
  /** Saves soon. Calls that arrive while a save is pending are folded into it. */
  schedule(): void;
  /** Saves now if a save is pending, and waits for it. */
  flush(): Promise<void>;
}

/** Saves `snapshot()` to `file`, at most once per `delayMs`. Failures are logged, never thrown. */
export function createGalleryWriter(file: string, snapshot: () => SavedGalleries, delayMs = 500): GalleryWriter {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let writing: Promise<void> = Promise.resolve();

  function write(): Promise<void> {
    timer = null;
    writing = writing
      .then(() => writeGalleries(file, snapshot()))
      .catch((error: unknown) => console.error("[image-viewer] could not save the galleries:", error));
    return writing;
  }

  return {
    schedule() {
      timer ??= setTimeout(write, delayMs);
    },
    flush() {
      if (timer === null) return writing;
      clearTimeout(timer);
      return write();
    },
  };
}
