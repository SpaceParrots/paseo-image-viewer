import type { ImageRef } from "../shared/images";
import type { PanelRequest, ViewerState, WorkspaceImage } from "../shared/rpc";

/** A gallery keeps this many images; adding more drops the oldest. */
export const GALLERY_LIMIT = 50;

/** One chat: an agent and the workspace it works in. Each session has its own gallery. */
export interface Session {
  agentId: string;
  workspaceId: string;
}

/** The session images go to when they are opened without a chat, as from the Files browser. */
export function workspaceSession(workspaceId: string): Session {
  return { agentId: `workspace:${workspaceId}`, workspaceId };
}

/** One session's images. One entry per file path, oldest first. */
interface Gallery {
  workspaceId: string;
  /** The image the side panel opens on; null while the gallery is empty. */
  currentPath: string | null;
  images: readonly ImageRef[];
  /** Counts how often an image was explicitly shown. */
  revision: number;
}

/** What gets saved of a gallery. */
export interface SavedGallery {
  workspaceId: string;
  paths: string[];
}

type Listener<Value> = (value: Value) => void;

function emptyGallery(workspaceId: string): Gallery {
  return { workspaceId, currentPath: null, images: [], revision: 0 };
}

/** Adds `image` at the end, or refreshes the entry of the same path where it stands. */
function withImage(gallery: Gallery, image: ImageRef): Gallery {
  const known = gallery.images.some((entry) => entry.path === image.path);
  const images = known
    ? gallery.images.map((entry) => (entry.path === image.path ? image : entry))
    : [...gallery.images, image].slice(-GALLERY_LIMIT);
  const currentStillListed = images.some((entry) => entry.path === gallery.currentPath);
  return { ...gallery, images, currentPath: currentStillListed ? gallery.currentPath : image.path };
}

/** Removes a path. When it was the current image, its neighbour takes over. */
function withoutPath(gallery: Gallery, path: string): Gallery {
  const index = gallery.images.findIndex((entry) => entry.path === path);
  if (index === -1) return gallery;
  const images = gallery.images.filter((entry) => entry.path !== path);
  const neighbour = images[index] ?? images[index - 1] ?? null;
  return {
    ...gallery,
    images,
    currentPath: gallery.currentPath === path ? (neighbour?.path ?? null) : gallery.currentPath,
  };
}

/** Puts `image` where `oldPath` was, for a file that was renamed. */
function withRenamed(gallery: Gallery, oldPath: string, image: ImageRef): Gallery {
  if (!gallery.images.some((entry) => entry.path === oldPath)) return gallery;
  // A stale entry under the new path would make two entries of one file.
  const others = gallery.images.filter((entry) => entry.path !== image.path || entry.path === oldPath);
  return {
    ...gallery,
    images: others.map((entry) => (entry.path === oldPath ? image : entry)),
    currentPath: gallery.currentPath === oldPath ? image.path : gallery.currentPath,
  };
}

/** Puts saved images in front of the ones that arrived since the daemon started. */
function withRestored(gallery: Gallery, saved: readonly ImageRef[]): Gallery {
  const listed = new Set(gallery.images.map((entry) => entry.path));
  const images = [...saved.filter((entry) => !listed.has(entry.path)), ...gallery.images].slice(-GALLERY_LIMIT);
  if (images.length === gallery.images.length) return gallery;
  return { ...gallery, images, currentPath: gallery.currentPath ?? images.at(-1)?.path ?? null };
}

/**
 * The image galleries, held in the daemon so every connected app sees the same thing. Each
 * session has its own gallery. A workspace's side panel shows one of them: the gallery of the
 * session that was last worked in, until another one is chosen.
 */
export interface ViewerStore {
  /** What the side panel of a workspace shows. */
  get(workspaceId: string): ViewerState;
  /** Adds an image to a session's gallery without changing what the panel shows. */
  add(session: Session, image: ImageRef): void;
  /** Adds an image, makes it the current one and turns the panel to this session. */
  show(session: Session, image: ImageRef): void;
  /** Turns the workspace's panel to this session's gallery, and to `path` if the gallery lists it. */
  focus(session: Session, path?: string): void;
  /** The images of every session of a workspace. */
  workspaceImages(workspaceId: string): WorkspaceImage[];
  /** The images of all galleries, one entry per session and file. */
  allImages(): ImageRef[];
  /** Takes an image out of a session's gallery. The file stays on disk. */
  remove(agentId: string, path: string): void;
  /** Drops a session's gallery, as when its chat is archived. */
  forget(agentId: string): void;
  /** Follows a file that was renamed on disk, in every gallery that lists it. */
  renameFile(oldPath: string, image: ImageRef): void;
  /** Drops a file that was deleted from disk, from every gallery that lists it. */
  removeFile(path: string): void;
  /** Adds the images saved before a restart, ahead of any that arrived since. */
  restore(session: Session, images: readonly ImageRef[]): void;
  /** Every gallery that has images, by agent ID. This is what gets saved. */
  snapshot(): Record<string, SavedGallery>;
  /** Calls `listener` after every change to what the workspace's panel shows. */
  subscribe(workspaceId: string, listener: Listener<ViewerState>): () => void;
  /** Calls `listener` after every change to any gallery. */
  onChange(listener: () => void): () => void;
  /** Asks every connected app to bring the workspace's panel into view. */
  requestPanel(request: PanelRequest): void;
  onPanelRequest(listener: Listener<PanelRequest>): () => void;
}

export function createViewerStore(): ViewerStore {
  const galleries = new Map<string, Gallery>();
  /** The session each workspace's panel is turned to. */
  const focused = new Map<string, string>();
  const stateListeners = new Map<string, Set<Listener<ViewerState>>>();
  const changeListeners = new Set<() => void>();
  const requestListeners = new Set<Listener<PanelRequest>>();

  function get(workspaceId: string): ViewerState {
    const sessions = [...galleries]
      .filter(([, gallery]) => gallery.workspaceId === workspaceId && gallery.images.length > 0)
      .map(([agentId, gallery]) => ({ agentId, count: gallery.images.length }));
    const agentId = focused.get(workspaceId) ?? sessions.at(-1)?.agentId ?? null;
    const gallery = (agentId && galleries.get(agentId)) || emptyGallery(workspaceId);
    return {
      agentId,
      currentPath: gallery.currentPath,
      images: [...gallery.images],
      revision: gallery.revision,
      sessions,
    };
  }

  function notify(workspaceId: string): void {
    const listeners = stateListeners.get(workspaceId);
    if (listeners?.size) {
      const state = get(workspaceId);
      for (const listener of listeners) listener(state);
    }
    for (const listener of changeListeners) listener();
  }

  /** Changes one gallery, creating it when `workspaceId` is given. Returns whether it changed. */
  function change(agentId: string, workspaceId: string | null, apply: (gallery: Gallery) => Gallery): boolean {
    const previous = galleries.get(agentId) ?? (workspaceId === null ? null : emptyGallery(workspaceId));
    if (!previous) return false;
    const next = apply(previous);
    if (next === previous) return false;
    galleries.set(agentId, next);
    return true;
  }

  function update(session: Session, apply: (gallery: Gallery) => Gallery, refocused = false): void {
    if (change(session.agentId, session.workspaceId, apply) || refocused) notify(session.workspaceId);
  }

  function updateAll(apply: (gallery: Gallery) => Gallery): void {
    const touched = new Set<string>();
    for (const [agentId, gallery] of [...galleries]) {
      if (change(agentId, null, apply)) touched.add(gallery.workspaceId);
    }
    for (const workspaceId of touched) notify(workspaceId);
  }

  /** Turns the workspace's panel to a session. Returns whether that was a change. */
  function turnTo({ agentId, workspaceId }: Session): boolean {
    if (focused.get(workspaceId) === agentId) return false;
    focused.set(workspaceId, agentId);
    return true;
  }

  return {
    get,
    add: (session, image) => update(session, (gallery) => withImage(gallery, image)),

    show(session, image) {
      const refocused = turnTo(session);
      update(
        session,
        (gallery) => ({ ...withImage(gallery, image), currentPath: image.path, revision: gallery.revision + 1 }),
        refocused,
      );
    },

    focus(session, path) {
      const refocused = turnTo(session);
      const listed = galleries.get(session.agentId)?.images.some((entry) => entry.path === path);
      if (path === undefined || !listed) {
        if (refocused) notify(session.workspaceId);
        return;
      }
      update(session, (gallery) => ({ ...gallery, currentPath: path, revision: gallery.revision + 1 }));
    },

    workspaceImages: (workspaceId) =>
      [...galleries]
        .filter(([, gallery]) => gallery.workspaceId === workspaceId)
        .flatMap(([agentId, gallery]) => gallery.images.map((image) => ({ agentId, image }))),

    allImages: () => [...galleries.values()].flatMap((gallery) => gallery.images),

    remove(agentId, path) {
      const workspaceId = galleries.get(agentId)?.workspaceId;
      if (workspaceId && change(agentId, null, (gallery) => withoutPath(gallery, path))) notify(workspaceId);
    },

    forget(agentId) {
      // A chat can be in focus without having a gallery, so look for both.
      const workspaces = new Set([...focused].filter(([, id]) => id === agentId).map(([workspaceId]) => workspaceId));
      const gallery = galleries.get(agentId);
      if (gallery) workspaces.add(gallery.workspaceId);
      galleries.delete(agentId);
      for (const workspaceId of workspaces) {
        focused.delete(workspaceId);
        notify(workspaceId);
      }
    },

    renameFile: (oldPath, image) => updateAll((gallery) => withRenamed(gallery, oldPath, image)),
    removeFile: (path) => updateAll((gallery) => withoutPath(gallery, path)),
    restore: (session, images) => update(session, (gallery) => withRestored(gallery, images)),

    snapshot: () =>
      Object.fromEntries(
        [...galleries]
          .filter(([, gallery]) => gallery.images.length > 0)
          .map(([agentId, gallery]): [string, SavedGallery] => [
            agentId,
            { workspaceId: gallery.workspaceId, paths: gallery.images.map((image) => image.path) },
          ]),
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
