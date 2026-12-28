import { randomUUID } from "node:crypto";
import { type AgentToolDefinition, type AgentToolResult, defineAgentTool } from "@getpaseo/plugin/server";
import { z } from "zod";
import { type ShownImages, appendImageRow } from "./chat-rows";
import type { RowImage } from "../shared/images";
import { ImageFileError, describeImage, uniqueByPath } from "./image-files";
import type { ViewerStore } from "./viewer-store";

const pathInput = z
  .string()
  .min(1)
  .describe("Path to the image file. Absolute, or relative to your working directory.");

/** Reports a file the viewer refuses as a tool error the agent can read and act on. */
async function reportingImageErrors(run: () => Promise<AgentToolResult>): Promise<AgentToolResult> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ImageFileError) return { isError: true, text: error.message };
    throw error;
  }
}

/** Images per `show_images` call; more would bury the conversation. */
export const MAX_IMAGES_PER_CALL = 12;

/** The tools every agent gets: two put images in the chat, one opens an image beside the chat. */
export function createAgentTools(store: ViewerStore, shown: ShownImages): AgentToolDefinition[] {
  const showImage = defineAgentTool({
    name: "show_image",
    title: "Show image in chat",
    description:
      "Display an image file inline in the Paseo chat, where the user can click it to enlarge. " +
      "Use it when the user asks to see or show an image, and for existing images you want them " +
      "to look at. Images you create or modify during a turn appear in the chat on their own " +
      "when the turn ends, so you do not need to call this for them. " +
      "Supports PNG, JPEG, GIF, WebP, AVIF, BMP and SVG up to 20 MB.",
    input: z.object({
      path: pathInput,
      caption: z.string().max(300).optional().describe("One short line shown under the image."),
    }),
    execute: ({ path, caption }, { agent, paseo }) =>
      reportingImageErrors(async () => {
        const image = await describeImage(path, agent.cwd);
        await appendImageRow(paseo, agent.id, `tool-${randomUUID()}`, {
          images: [image],
          caption: caption ?? null,
          source: "tool",
        });
        shown.mark(agent.id, image);
        if (agent.workspaceId) store.add({ agentId: agent.id, workspaceId: agent.workspaceId }, image);
        return { text: `Showing ${image.name} in the chat.`, structuredContent: { path: image.path } };
      }),
  });

  const showImages = defineAgentTool({
    name: "show_images",
    title: "Show several images in chat",
    description:
      "Display several image files together in one row of the Paseo chat, each with its own " +
      "caption. Use it to present options or variants for the user to choose from, or images that " +
      `belong together. Takes up to ${MAX_IMAGES_PER_CALL} images. ` +
      "Supports PNG, JPEG, GIF, WebP, AVIF, BMP and SVG up to 20 MB each.",
    input: z.object({
      images: z
        .array(
          z.object({
            path: pathInput,
            caption: z.string().max(120).optional().describe('A short label under this image, such as "A: dark".'),
          }),
        )
        .min(1)
        .max(MAX_IMAGES_PER_CALL),
      caption: z.string().max(300).optional().describe("One short line shown under the whole row."),
    }),
    execute: async ({ images: requested, caption }, { agent, paseo }) => {
      const results = await Promise.allSettled(
        requested.map(async (entry): Promise<RowImage> => ({
          ...(await describeImage(entry.path, agent.cwd)),
          caption: entry.caption ?? null,
        })),
      );
      const refused = results.flatMap((result) => {
        if (result.status === "fulfilled") return [];
        if (result.reason instanceof ImageFileError) return [result.reason.message];
        throw result.reason;
      });
      const images = uniqueByPath(
        results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : [])),
      );
      if (images.length === 0) return { isError: true, text: refused.join("\n") };

      await appendImageRow(paseo, agent.id, `tool-${randomUUID()}`, { images, caption: caption ?? null, source: "tool" });
      for (const { caption: _caption, ...image } of images) {
        shown.mark(agent.id, image);
        if (agent.workspaceId) store.add({ agentId: agent.id, workspaceId: agent.workspaceId }, image);
      }
      const summary = `Showing ${images.map((image) => image.name).join(", ")} in the chat.`;
      return {
        text: refused.length > 0 ? `${summary} Not shown:\n${refused.join("\n")}` : summary,
        structuredContent: { paths: images.map((image) => image.path) },
      };
    },
  });

  const openImagePanel = defineAgentTool({
    name: "open_image_panel",
    title: "Open image in side panel",
    description:
      "Open an image file in the Paseo side panel on the right, next to the chat, so the user " +
      "can keep looking at it while they continue to write prompts. Use it when the user asks " +
      "to open or view an image in Paseo, in the side panel, in the viewer, on the right, or " +
      "beside the chat. Supports PNG, JPEG, GIF, WebP, AVIF, BMP and SVG up to 20 MB.",
    input: z.object({ path: pathInput }),
    execute: ({ path }, { agent }) =>
      reportingImageErrors(async () => {
        if (!agent.workspaceId) {
          return { isError: true, text: "This agent has no workspace, so there is no side panel to open." };
        }
        const image = await describeImage(path, agent.cwd);
        store.show({ agentId: agent.id, workspaceId: agent.workspaceId }, image);
        store.requestPanel({ workspaceId: agent.workspaceId, agentId: agent.id });
        return { text: `Opened ${image.name} in the side panel.`, structuredContent: { path: image.path } };
      }),
  });

  return [showImage, showImages, openImagePanel];
}
