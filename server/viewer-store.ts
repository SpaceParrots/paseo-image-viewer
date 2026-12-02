import type { ImageRef } from "../shared/images";
import type { PanelRequest, ViewerState } from "../shared/rpc";

/** A gallery keeps this many images; adding more drops the oldest. */
export const GALLERY_LIMIT = 200;

const EMPTY_STATE: ViewerState = { currentPath: null, images: [], revision: 0 };

type Listener<Value> = (value: Value) => void;

/** Adds `image` at the end, or refreshes the entry of the same path where it stands. */
function withImage(state: ViewerState, image: ImageRef): ViewerState {
  const known = state.images.some((entry) => entry.path === image.path);
  const images = known
    ? state.images.map((entry) => (entry.path === image.path ? image : entry))
    : [...state.images, image].slice(-GALLERY_LIMIT);
  const currentStillListed = images.some((entry) => entry.path === state.currentPath);
  return { ...state, images, currentPath: currentStillListed ? state.currentPath : image.path };
}

/** Removes a path. When it was the current image, its neighbour takes over. */
function withoutPath(state: ViewerState, path: string): ViewerState {
  const index = state.images.findIndex((entry) => entry.path === path);
  if (index === -1) return state;
  const images = state.images.filter((entry) => entry.path !== path);
  const neighbour = images[index] ?? images[index - 1] ?? null;
  return {
    ...state,
    images,
    currentPath: state.currentPath === path ? (neighbour?.path ?? null) : state.currentPath,
  };
}

/** Puts saved images in front of the ones that arrived since the daemon started. */
function withRestored(state: ViewerState, saved: readonly ImageRef[]): ViewerState {
  const listed = new Set(state.images.map((entry) => entry.path));
  const images = [...saved.filter((entry) => !listed.has(entry.path)), ...state.images].slice(-GALLERY_LIMIT);
  if (images.length === state.images.length) return state;
  return { ...state, images, currentPath: state.currentPath ?? images.at(-1)?.path ?? null };
}

/** Puts `image` where `oldPath` was, for a file that was renamed. */
function withRenamed(state: ViewerState, oldPath: string, image: ImageRef): ViewerState {
  if (!state.images.some((entry) => entry.path === oldPath)) return state;
  // A stale entry under the new path would make two entries of one file.
  const others = state.images.filter((entry) => entry.path !== image.path || entry.path === oldPath);
  return {
    ...state,
    images: others.map((entry) => (entry.path === oldPath ? image : entry)),
    currentPath: state.currentPath === oldPath ? image.path : state.currentPath,
  };
}

/**
 * The image gallery of each workspace, held in the daemon so every connected app sees the same
 * thing. One entry per file path, oldest first. `currentPath` is the image the side panel opens
 * on; `revision` counts how often an image was explicitly shown.
 */
export interface ViewerStore {
  get(workspaceId: string): ViewerState;
  /** Adds an image to the gallery without changing what the panel shows. */
  add(workspaceId: string, image: ImageRef): void;
  /** Adds an image and makes it the current one. */
  show(workspaceId: string, image: ImageRef): void;
  /** Takes an image out of the gallery. The file stays on disk. */
  remove(workspaceId: string, path: string): void;
  /** Follows a file that was renamed on disk, in every gallery that lists it. */
  renameFile(oldPath: string, image: ImageRef): void;
  /** Drops a file that was deleted from disk, from every gallery that lists it. */
  removeFile(path: string): void;
  /** Adds the images saved before a restart, ahead of any that arrived since. */
  restore(workspaceId: string, images: readonly ImageRef[]): void;
  /** The paths of every gallery, by workspace. This is what gets saved. */
  snapshot(): Record<string, string[]>;
  /** Calls `listener` after every change to the workspace. Returns the unsubscribe function. */
  subscribe(workspaceId: string, listener: Listener<ViewerState>): () => void;
  /** Calls `listener` after every change to any gallery. */
  onChange(listener: () => void): () => void;
  /** Asks every connected app to bring the workspace's panel into view. */
  requestPanel(request: PanelRequest): void;
  onPanelRequest(listener: Listener<PanelRequest>): () => void;
}

export function createViewerStore(): ViewerStore {
  const states = new Map<string, ViewerState>();
  const stateListeners = new Map<string, Set<Listener<ViewerState>>>();
  const changeListeners = new Set<() => void>();
  const requestListeners = new Set<Listener<PanelRequest>>();

  const get = (workspaceId: string) => states.get(workspaceId) ?? EMPTY_STATE;

  function update(workspaceId: string, change: (state: ViewerState) => ViewerState): void {
    const previous = get(workspaceId);
    const next = change(previous);
    if (next === previous) return;
    states.set(workspaceId, next);
    for (const listener of stateListeners.get(workspaceId) ?? []) listener(next);
    for (const listener of changeListeners) listener();
  }

  function updateAll(change: (state: ViewerState) => ViewerState): void {
    for (const workspaceId of [...states.keys()]) update(workspaceId, change);
  }

  return {
    get,
    add: (workspaceId, image) => update(workspaceId, (state) => withImage(state, image)),
    show: (workspaceId, image) =>
      update(workspaceId, (state) => ({
        ...withImage(state, image),
        currentPath: image.path,
        revision: state.revision + 1,
      })),
    remove: (workspaceId, path) => update(workspaceId, (state) => withoutPath(state, path)),
    renameFile: (oldPath, image) => updateAll((state) => withRenamed(state, oldPath, image)),
    removeFile: (path) => updateAll((state) => withoutPath(state, path)),

    restore: (workspaceId, images) => update(workspaceId, (state) => withRestored(state, images)),

    snapshot: () =>
      Object.fromEntries(
        [...states]
          .filter(([, state]) => state.images.length > 0)
          .map(([workspaceId, state]) => [workspaceId, state.images.map((image) => image.path)]),
      ),

    subscribe(workspaceId, listener) {
      const listeners = stateListeners.get(workspaceId) ?? new Set();
      listeners.add(listener);
      stateListeners.set(workspaceId, listeners);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stateListeners.delete(workspaceId);
      };
    },

    onChange(listener) {
      changeListeners.add(listener);
      return () => {
        changeListeners.delete(listener);
      };
    },

    requestPanel(request) {
      for (const listener of requestListeners) listener(request);
    },

    onPanelRequest(listener) {
      requestListeners.add(listener);
      return () => {
        requestListeners.delete(listener);
      };
    },
  };
}
