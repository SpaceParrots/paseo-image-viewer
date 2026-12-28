import type { ImageRef } from "../shared/images";
import { createQueue } from "./queue";

export type ImageSource = Pick<ImageRef, "path" | "modifiedAt">;

export interface ImageReaders {
  image(input: { path: string }): Promise<{ mimeType: string; base64: string }>;
  thumbnail(input: {
    path: string;
    maxEdge: number;
  }): Promise<{ mimeType: string; base64: string; original: boolean }>;
}

export interface ImageCache {
  /** Loads an image as a data URI, once per file version and size, however many components ask. */
  load(readers: ImageReaders, image: ImageSource, maxEdge?: number): Promise<string>;
}

/**
 * Keeps up to `limitChars` characters of data URIs, dropping the least recently used ones first.
 * Previews are loaded `previewConcurrency` at a time; an image opened at full size never waits.
 */
export function createImageCache(limitChars: number, previewConcurrency: number): ImageCache {
  /** Insertion-ordered: the first key is the least recently used. */
  const entries = new Map<string, Promise<string>>();
  const sizes = new Map<string, number>();
  const enqueue = createQueue(previewConcurrency);

  function evict(key: string): void {
    entries.delete(key);
    sizes.delete(key);
  }

  /** Drops the least recently used images until the rest fit; the newest one always stays. */
  function trim(): void {
    let total = 0;
    for (const size of sizes.values()) total += size;
    for (const key of [...entries.keys()].slice(0, -1)) {
      if (total <= limitChars) return;
      total -= sizes.get(key) ?? 0;
      evict(key);
    }
  }

  function recall(key: string): Promise<string> | undefined {
    const known = entries.get(key);
    if (known) {
      entries.delete(key);
      entries.set(key, known);
    }
    return known;
  }

  function remember(key: string, loading: Promise<string>): Promise<string> {
    entries.set(key, loading);
    loading.then(
      (uri) => {
        if (entries.get(key) !== loading) return;
        sizes.set(key, uri.length);
        trim();
      },
      // A failed read must not be remembered: the file may appear or shrink later.
      () => {
        if (entries.get(key) === loading) evict(key);
      },
    );
    return loading;
  }

  return {
    load(readers, image, maxEdge) {
      const full = `${image.path}\n${image.modifiedAt}`;
      const loaded = sizes.has(full) || maxEdge === undefined ? recall(full) : undefined;
      if (loaded) return loaded;
      if (maxEdge === undefined) {
        return remember(
          full,
          readers.image({ path: image.path }).then(({ mimeType, base64 }) => `data:${mimeType};base64,${base64}`),
        );
      }
      const small = `${full}\n${maxEdge}`;
      const known = recall(small);
      if (known) return known;
      const loading = remember(
        small,
        enqueue(() => readers.thumbnail({ path: image.path, maxEdge })).then(({ mimeType, base64, original }) => {
          const uri = `data:${mimeType};base64,${base64}`;
          // The preview is the whole image, so enlarging it needs no second transfer.
          if (original && !entries.has(full)) {
            if (entries.get(small) === loading) evict(small);
            void remember(full, Promise.resolve(uri));
          }
          return uri;
        }),
      );
      return loading;
    },
  };
}
