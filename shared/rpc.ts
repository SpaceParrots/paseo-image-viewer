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
 * Makes an image the current one in a workspace's side panel and asks every connected app to
 * open that panel. A relative `path` resolves against `cwd`.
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

/** What the side panel of one workspace shows. */
export const viewerStateSchema = z.object({
  /** Path of the image on display; null until the first image arrives. */
  currentPath: z.string().nullable(),
  /** Images shown in this workspace since the daemon started, newest first. */
  images: z.array(imageRefSchema),
  /** Counts the images shown so far. It changes even when the same image is shown again. */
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
