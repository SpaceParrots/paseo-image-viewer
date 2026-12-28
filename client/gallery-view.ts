import type { WorkspaceImage } from "../shared/rpc";

export type GallerySort = "gallery" | "newest" | "name" | "largest";

export const SORT_LABELS: Readonly<Record<GallerySort, string>> = {
  gallery: "Gallery order",
  newest: "Newest first",
  name: "Name",
  largest: "Largest first",
};

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

const COMPARE: Readonly<Record<GallerySort, ((a: WorkspaceImage, b: WorkspaceImage) => number) | null>> = {
  gallery: null,
  newest: (a, b) => b.image.modifiedAt - a.image.modifiedAt,
  name: (a, b) => byName.compare(a.image.name, b.image.name),
  largest: (a, b) => b.image.bytes - a.image.bytes,
};

/** One entry per file. A file that several sessions list is shown as the current session's. */
export function oncePerFile(entries: readonly WorkspaceImage[], currentAgentId: string | null): WorkspaceImage[] {
  const byPath = new Map<string, WorkspaceImage>();
  for (const entry of entries) {
    if (!byPath.has(entry.image.path) || entry.agentId === currentAgentId) byPath.set(entry.image.path, entry);
  }
  return [...byPath.values()];
}

/** The entries whose path contains every word of `query`, in the chosen order. */
export function arrangeGallery(
  entries: readonly WorkspaceImage[],
  { query, sort }: { query: string; sort: GallerySort },
): WorkspaceImage[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = entries.filter(({ image }) => words.every((word) => image.path.toLowerCase().includes(word)));
  const compare = COMPARE[sort];
  return compare ? found.sort(compare) : found;
}
