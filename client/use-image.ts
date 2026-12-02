import { useRpc } from "@getpaseo/plugin/client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ImageRef } from "../shared/images";
import { readImageRpc } from "../shared/rpc";

/**
 * Loaded images kept in memory, shared by chat rows, the detail view and the side panel. Bounded
 * by total size, because one image can be a 27 MB string.
 */
const CACHE_LIMIT_CHARS = 96 * 1024 * 1024;

type ImageSource = Pick<ImageRef, "path" | "modifiedAt">;
type ReadImage = (input: { path: string }) => Promise<{ mimeType: string; base64: string }>;

/** Insertion-ordered: the first key is the least recently used. */
const cache = new Map<string, Promise<string>>();
const sizes = new Map<string, number>();

function evict(key: string): void {
  cache.delete(key);
  sizes.delete(key);
}

/** Drops the least recently used images until the rest fit; the newest one always stays. */
function trimCache(): void {
  let total = 0;
  for (const size of sizes.values()) total += size;
  for (const key of [...cache.keys()].slice(0, -1)) {
    if (total <= CACHE_LIMIT_CHARS) return;
    total -= sizes.get(key) ?? 0;
    evict(key);
  }
}

function cacheKey(image: ImageSource): string {
  return `${image.path}\n${image.modifiedAt}`;
}

/** Loads an image as a data URI, once per file version, however many components ask. */
function loadImageUri(read: ReadImage, image: ImageSource): Promise<string> {
  const key = cacheKey(image);
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }
  const loading = read({ path: image.path }).then(
    ({ mimeType, base64 }) => `data:${mimeType};base64,${base64}`,
  );
  cache.set(key, loading);
  loading.then(
    (uri) => {
      if (cache.get(key) !== loading) return;
      sizes.set(key, uri.length);
      trimCache();
    },
    // A failed read must not be remembered: the file may appear or shrink later.
    () => evict(key),
  );
  return loading;
}

/** Returns a function that loads an image as a data URI on demand, through the shared cache. */
export function useImageLoader(): (image: ImageSource) => Promise<string> {
  const read = useRpc(readImageRpc);
  const readRef = useRef(read);
  readRef.current = read;
  return useCallback((image: ImageSource) => loadImageUri(readRef.current, image), []);
}

export type ImageUriState =
  | { status: "loading" }
  | { status: "ready"; uri: string }
  | { status: "error"; message: string };

const LOADING: ImageUriState = { status: "loading" };

/** The image as a URI an `<Image>` can show, fetched from the daemon. */
export function useImageUri(image: ImageSource): ImageUriState {
  const read = useRpc(readImageRpc);
  // The effect below must not restart when the host hands out a new function identity.
  const readRef = useRef(read);
  readRef.current = read;

  const { path, modifiedAt } = image;
  const key = cacheKey(image);
  const [settled, setSettled] = useState<{ key: string; state: ImageUriState } | null>(null);

  useEffect(() => {
    let active = true;
    const settle = (state: ImageUriState) => {
      if (active) setSettled({ key, state });
    };
    loadImageUri(readRef.current, { path, modifiedAt }).then(
      (uri) => settle({ status: "ready", uri }),
      (error: unknown) =>
        settle({ status: "error", message: error instanceof Error ? error.message : String(error) }),
    );
    return () => {
      active = false;
    };
  }, [key, path, modifiedAt]);

  // A result for another file version is stale: report loading until this one settles.
  return settled?.key === key ? settled.state : LOADING;
}
