import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";
import { imageRefSchema } from "./images";

/** Loads one image file from the daemon host. Refuses anything that is not an image. */
export const readImageRpc = defineRpc({
  name: "image.read",
  input: z.object({ path: z.string().min(1) }),
  output: z.object({
    image: imageRefSchema,
    mimeType: z.string(),
    base64: z.string(),
  }),
});

/**
 * Loads an image for a small preview, scaled down so that its longer side has `maxEdge` pixels
 * where the daemon can do that and it saves something. Otherwise this is the original.
 */
export const readThumbnailRpc = defineRpc({
  name: "image.thumbnail",
  input: z.object({ path: z.string().min(1), maxEdge: z.number().int().min(16).max(2048) }),
  /** `original`: these are the file's own bytes, so there is no need to load it again to enlarge it. */
  output: z.object({ mimeType: z.string(), base64: z.string(), original: z.boolean() }),
});

/** The image as it is on disk now, and the earlier versions of it that were kept, newest first. */
export const imageVersionsRpc = defineRpc({
  name: "image.versions",
  input: z.object({ path: z.string().min(1) }),
  output: z.object({ current: imageRefSchema, versions: z.array(imageRefSchema) }),
});

/**
 * Adds an image to a workspace's gallery, makes it the current one and asks every connected app
 * to open the side panel. A relative `path` resolves against `cwd`.
 */
export const showInPanelRpc = defineRpc({
  name: "viewer.show",
  input: z.object({
    workspaceId: z.string().min(1),
    agentId: z.string().nullable(),
    path: z.string().min(1),
    cwd: z.string().nullable(),
  }),
  output: z.object({ image: imageRefSchema }),
});

/** What a workspace's side panel shows: the gallery of one session, and which others there are. */
export const viewerStateSchema = z.object({
  /** The session whose gallery this is; null while the workspace has none. */
  agentId: z.string().nullable(),
  /** Every session of the workspace that has images, with how many. */
  sessions: z.array(z.object({ agentId: z.string(), count: z.number().int().positive() })),
  /** Path of the image the side panel opens on; null while the gallery is empty. */
  currentPath: z.string().nullable(),
  /** One entry per file path, oldest first. */
  images: z.array(imageRefSchema),
  /** Counts explicit requests to show an image. It changes even when the same image is shown again. */
  revision: z.number().int().nonnegative(),
});
export type ViewerState = z.infer<typeof viewerStateSchema>;

/** Streams a workspace's viewer state: once on subscribe, then after every change. */
export const viewerStateSubscription = defineSubscription({
  name: "viewer.state",
  input: z.object({ workspaceId: z.string().min(1) }),
  event: viewerStateSchema,
});

/** A request from the daemon to bring a workspace's side panel into view. */
export const panelRequestSchema = z.object({
  workspaceId: z.string().min(1),
  agentId: z.string().nullable(),
});
export type PanelRequest = z.infer<typeof panelRequestSchema>;

export const panelRequestSubscription = defineSubscription({
  name: "viewer.requests",
  input: z.object({}),
  event: panelRequestSchema,
});

/** Takes an image out of a session's gallery. The file stays on disk. */
export const removeFromGalleryRpc = defineRpc({
  name: "gallery.remove",
  input: z.object({ agentId: z.string().min(1), path: z.string().min(1) }),
  output: z.object({}),
});

/** Turns a workspace's side panel to the gallery of another session, and to `path` in it if given. */
export const focusSessionRpc = defineRpc({
  name: "gallery.focus",
  input: z.object({ workspaceId: z.string().min(1), agentId: z.string().min(1), path: z.string().optional() }),
  output: z.object({}),
});

/** The images of every session of a workspace, one entry per session and file. */
export const workspaceImagesRpc = defineRpc({
  name: "gallery.workspace",
  input: z.object({ workspaceId: z.string().min(1) }),
  output: z.object({ entries: z.array(z.object({ agentId: z.string(), image: imageRefSchema })) }),
});
export type WorkspaceImage = z.infer<typeof workspaceImagesRpc.output>["entries"][number];

const imagePathInput = z.object({ path: z.string().min(1) });

/** Shows an image in the file manager of the daemon machine. */
export const revealFileRpc = defineRpc({ name: "file.reveal", input: imagePathInput, output: z.object({}) });

/** Renames an image inside its folder. The extension cannot change. */
export const renameFileRpc = defineRpc({
  name: "file.rename",
  input: z.object({ path: z.string().min(1), name: z.string().min(1).max(255) }),
  output: z.object({ image: imageRefSchema }),
});

/** Copies an image next to itself and returns the copy. */
export const duplicateFileRpc = defineRpc({
  name: "file.duplicate",
  input: imagePathInput,
  output: z.object({ image: imageRefSchema }),
});

/** Deletes an image from disk for good. */
export const deleteFileRpc = defineRpc({ name: "file.delete", input: imagePathInput, output: z.object({}) });

/** What the app needs to know about the daemon machine to label its actions. */
export const hostInfoRpc = defineRpc({
  name: "host.info",
  input: z.object({}),
  output: z.object({ platform: z.string() }),
});
