/**
 * The text route from an agent to the viewer. Agent tools only reach agents on hosts that have
 * Paseo's tool injection switched on, so agents are also told two phrases they can put in a
 * reply. The plugin acts on them when the turn ends.
 */

export type DirectiveAction = "chat" | "panel";

export interface Directive {
  action: DirectiveAction;
  /** As written by the agent; not yet resolved or checked. */
  path: string;
}

const PHRASES: Readonly<Record<DirectiveAction, string>> = {
  chat: "Show image in chat",
  panel: "Open image in side panel",
};

/** Appended to every agent's instructions when its session opens. */
export const AGENT_INSTRUCTIONS = [
  "This chat runs in Paseo with the Image viewer plugin, which can show image files to the user.",
  "Image files you create or modify during a turn appear in the chat on their own when the turn ends.",
  "For anything else, use the show_image, show_images and open_image_panel tools if you have them.",
  "Without those tools, write a directive on a line of its own, with an absolute path:",
  `"${PHRASES.chat}: <path>" shows an existing image inline in the chat.`,
  `"${PHRASES.panel}: <path>" opens it in the side panel on the right, next to the chat.`,
  "Use the side panel when the user asks to open or view an image in Paseo, in the side panel, in the viewer, or beside the chat.",
  "Directives take effect when your turn ends.",
].join(" ");

const DIRECTIVE_LINE = new RegExp(
  // Optional list or quote marker, the phrase, then the path, which may be wrapped in backticks or quotes.
  String.raw`^[ \t]*(?:[-*>][ \t]+)?(${PHRASES.chat}|${PHRASES.panel}):[ \t]*(.+?)[ \t]*$`,
  "gim",
);

/** Removes wrapping quotes or backticks, and the full stop of a sentence that ends in a path. */
function unwrap(path: string): string {
  return path
    .replace(/[.,!]+$/, "")
    .replace(/^([`"'])(.*)\1$/, "$2")
    .trim();
}

/** Every directive in an assistant message, in the order written. */
export function parseDirectives(text: string): Directive[] {
  return Array.from(text.matchAll(DIRECTIVE_LINE), (match): Directive => {
    const action = match[1].toLowerCase() === PHRASES.chat.toLowerCase() ? "chat" : "panel";
    return { action, path: unwrap(match[2]) };
  }).filter((directive) => directive.path.length > 0);
}
