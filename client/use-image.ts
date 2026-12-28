import { useRpc } from "@getpaseo/plugin/client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ImageRef } from "../shared/images";
import { readImageRpc, readThumbnailRpc } from "../shared/rpc";
import { type ImageSource, createImageCache } from "./image-cache";

/**
 * Loaded images kept in memory, shared by chat rows, the detail view and the side panel. Bounded
 * by total size, because one image can be a 27 MB string.
 */
const CACHE_LIMIT_CHARS = 96 * 1024 * 1024;

/** Previews loaded at the same time. More would hold up everything else on a slow connection. */
const PREVIEW_CONCURRENCY = 3;

const images = createImageCache(CACHE_LIMIT_CHARS, PREVIEW_CONCURRENCY);

/** The two ways to ask the daemon for an image. Their identity never changes. */
function useReaders() {
  const image = useRpc(readImageRpc);
  const thumbnail = useRpc(readThumbnailRpc);
  // Effects below must not restart when the host hands out new function identities.
  const latest = useRef({ image, thumbnail });
  latest.current = { image, thumbnail };
  return latest;
}

/** Returns a function that loads an image as a data URI on demand, through the shared cache. */
export function useImageLoader(): (image: ImageSource) => Promise<string> {
  const readers = useReaders();
  return useCallback((image: ImageSource) => images.load(readers.current, image), [readers]);
}

export type ImageUriState =
  | { status: "loading" }
  | { status: "ready"; uri: string }
  | { status: "error"; message: string };

const LOADING: ImageUriState = { status: "loading" };

export interface ImageUriOptions {
  /** Ask for a copy scaled down to this many pixels; without it the image comes at full size. */
  maxEdge?: number;
  /** While false nothing is loaded and the state stays "loading". */
  enabled?: boolean;
}

/** The image as a URI an `<Image>` can show, fetched from the daemon. */
export function useImageUri(
  image: Pick<ImageRef, "path" | "modifiedAt">,
  { maxEdge, enabled = true }: ImageUriOptions = {},
): ImageUriState {
  const readers = useReaders();
  const { path, modifiedAt } = image;
  const key = `${path}\n${modifiedAt}\n${maxEdge ?? "full"}`;
  const [settled, setSettled] = useState<{ key: string; state: ImageUriState } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const settle = (state: ImageUriState) => {
      if (active) setSettled({ key, state });
    };
    images.load(readers.current, { path, modifiedAt }, maxEdge).then(
      (uri) => settle({ status: "ready", uri }),
      (error: unknown) =>
        settle({ status: "error", message: error instanceof Error ? error.message : String(error) }),
    );
    return () => {
      active = false;
    };
  }, [key, path, modifiedAt, maxEdge, enabled, readers]);

  // A result for another file version is stale: report loading until this one settles.
  return settled?.key === key ? settled.state : LOADING;
}
