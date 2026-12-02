import type { ImageRef } from "../shared/images";
import type { PanelRequest, ViewerState } from "../shared/rpc";

/** The side panel keeps this many recent images per workspace. */
const HISTORY_LIMIT = 30;

const EMPTY_STATE: ViewerState = { currentPath: null, images: [], revision: 0 };

type Listener<Value> = (value: Value) => void;

/**
 * What each workspace's side panel shows, held in the daemon so every connected app sees the
 * same thing. Lives in memory: a daemon restart empties the panels, the chat rows stay.
 */
export interface ViewerStore {
  get(workspaceId: string): ViewerState;
  /** Makes `image` the current one and moves it to the front of the workspace's history. */
  show(workspaceId: string, image: ImageRef): ViewerState;
  /** Calls `listener` after every change to the workspace. Returns the unsubscribe function. */
  subscribe(workspaceId: string, listener: Listener<ViewerState>): () => void;
  /** Asks every connected app to bring the workspace's panel into view. */
  requestPanel(request: PanelRequest): void;
  onPanelRequest(listener: Listener<PanelRequest>): () => void;
}

export function createViewerStore(): ViewerStore {
  const states = new Map<string, ViewerState>();
  const stateListeners = new Map<string, Set<Listener<ViewerState>>>();
  const requestListeners = new Set<Listener<PanelRequest>>();

  return {
    get: (workspaceId) => states.get(workspaceId) ?? EMPTY_STATE,

    show(workspaceId, image) {
      const previous = states.get(workspaceId) ?? EMPTY_STATE;
      const others = previous.images.filter((entry) => entry.path !== image.path);
      const next: ViewerState = {
        currentPath: image.path,
        images: [image, ...others].slice(0, HISTORY_LIMIT),
        revision: previous.revision + 1,
      };
      states.set(workspaceId, next);
      for (const listener of stateListeners.get(workspaceId) ?? []) listener(next);
      return next;
    },

    subscribe(workspaceId, listener) {
      const listeners = stateListeners.get(workspaceId) ?? new Set();
      listeners.add(listener);
      stateListeners.set(workspaceId, listeners);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stateListeners.delete(workspaceId);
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
