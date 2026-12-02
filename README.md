# Image viewer for Paseo

A [Paseo](https://paseo.sh) plugin that puts images where you are working: in the chat, in a full-window detail view, and in a side panel that stays open next to the chat while you keep writing prompts.

[![CI](https://github.com/kevmtt/paseo-image-viewer/actions/workflows/ci.yml/badge.svg)](https://github.com/kevmtt/paseo-image-viewer/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

## What you get

- **Images in the chat.** When an agent creates or changes an image during a turn, it appears in the chat when the turn ends. You do not have to ask.
- **A detail view.** Press an image in the chat to see it over the whole window. Zoom with the mouse wheel, the buttons or a double tap, and drag to pan.
- **A side panel.** Say "open that image in Paseo" and the agent opens it in the panel on the right. The chat stays usable, so you can look at the image and write the next prompt at the same time. The panel keeps a strip of the most recent images it has shown, so you can flip back.
- **No fight with other chat plugins.** The plugin adds its own rows to the chat and leaves every other row alone. It works alongside beautiful-chat and similar plugins that restyle the timeline. [Why this matters](#works-with-other-chat-plugins).

## Install

```bash
paseo plugin add git:kevmtt/paseo-image-viewer
```

Requires Paseo 0.18.2 or newer. The plugin has no runtime dependencies and no build step.

Paseo plugins are unsandboxed: the server half of this plugin runs as a normal process on the machine that runs your Paseo daemon. Read [Privacy and security](#privacy-and-security) before you install, as you should for any plugin.

To update later:

```bash
paseo plugin update paseo-image-viewer
```

## How to use it

### Let it happen

Ask an agent for something that produces an image: a chart, a screenshot, a generated picture, a resized logo. When the turn ends, the image is in the chat. Up to six images per turn are shown, in the order the agent mentioned them.

An image counts as "from this turn" when the agent mentioned its path and the file was created or modified while the turn was running. Images the agent only read or listed are left out, so a directory listing with two hundred PNGs does not flood the chat.

### Ask for it

| You say | What happens |
| --- | --- |
| "Show me `assets/logo.png`" | The image appears inline in the chat. |
| "Open the chart in Paseo" / "open it in the side panel" | The image opens in the side panel on the right. |

### Do it yourself

| Action | Result |
| --- | --- |
| Press an image in the chat | Opens the detail view. |
| **Open in side panel** in the detail view | Moves the image to the side panel and closes the detail view. |
| `/image path/to/file.png` in the composer | Opens that file in the side panel. Relative paths resolve against the agent's working directory. |
| `/image` | Opens the side panel as it is. |
| Command Center → **Open image viewer** | Opens the side panel. |

### Keys and gestures

| Where | Input | Effect |
| --- | --- | --- |
| Detail view | `Esc` | Close |
| Detail view | `←` `→` | Previous or next image of the same chat row |
| Any large view | Mouse wheel | Zoom in or out |
| Any large view | Double click or double tap | Switch between fit and 100% (200% for small images) |
| Any large view | Drag | Pan, once the image is larger than the view |

## How agents open images

There are two routes from an agent to the viewer. You do not have to choose; the plugin offers both and the agent uses what it has.

**Agent tools.** The plugin gives every agent two tools, `show_image` and `open_image_panel`. Tools act immediately, in the middle of a turn. Plugin tools follow Paseo's own agent tools setting, so they only reach agents when that setting is on. In recent Paseo versions it is on by default (**Settings → Host → Tools & prompts → Enable tools**). In Paseo 0.18.2 it is off by default, and you can turn it on with:

```bash
paseo daemon config set daemon.mcp.injectIntoAgents true
```

Be aware that this setting also gives your agents Paseo's own tools (creating agents, terminals, schedules). That is a decision about your setup, not about this plugin, which is why the plugin does not depend on it.

**Directive lines.** The plugin also adds a short note to each agent's instructions. It tells the agent that, without the tools, it can write one of these lines in its reply:

```text
Show image in chat: <path>
Open image in side panel: <path>
```

The plugin reads the reply when the turn ends and acts on the lines. This route works on every host, with one difference from the tools: it takes effect at the end of the turn, not in the middle.

## Works with other chat plugins

Paseo lets plugins restyle the chat through timeline transformers. For each chat item, the first transformer that claims it wins, and the others never see it. Two plugins that both transform tool calls therefore cannot both work: one of them silently loses, depending on install order.

This plugin registers no transformer. Its image rows are appended by the daemon as plugin-owned timeline items, a separate mechanism that no transformer touches. A plugin such as beautiful-chat keeps full control of messages, tool cards and reasoning, and the image rows sit between them.

## Limits

- Formats: PNG, JPEG, GIF, WebP, AVIF, BMP and SVG. Animated GIF and WebP play where the platform's image component plays them.
- Size: up to 20 MB per image. Larger files are refused with a message that says so.
- The side panel's history lives in the daemon's memory. Restarting the daemon empties the panel. The rows in the chat stay.
- Images are sent to the app at full size, also for thumbnails. Chats with many very large images use more memory than a thumbnailing viewer would.
- If the same workspace is open in several app windows or devices, a request to open the side panel opens it in all of them.
- The file has to be on a local disk of the machine that runs the daemon. Images at `http(s)` URLs are not fetched, and network shares (`\\host\share\…`) are refused.
- On iOS and Android, formats the platform cannot decode (SVG, and AVIF on older systems) show a message instead of the image.

## Privacy and security

- **What it reads.** The daemon half reads image files from the daemon machine's disk when the app asks for them. It accepts a path only if the extension is one of the supported image formats *and* the file's first bytes match that format, so the image RPC cannot be used to read a text file that was renamed to `.png`. It never writes, moves or deletes files. Within those checks it reads any image the daemon's user can read: every app connected to your daemon is trusted to ask for images by path, the same way it is trusted to run agents.
- **Where image data goes.** From the daemon to your Paseo app, over the connection Paseo already uses. Nowhere else. The plugin makes no network requests and has no telemetry.
- **What it sends to your agent provider.** One short paragraph is appended to each agent's system prompt (the note about directive lines, under 200 tokens), and the two tool definitions when tools are enabled. Tool results are one line of text such as "Showing chart.png in the chat." Image contents are not sent to the provider by this plugin.
- **What it stores.** Chat rows are stored by Paseo in the agent's timeline and contain the file's path, name, size, pixel dimensions and modification time. Nothing else is persisted.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Development

```bash
git clone https://github.com/kevmtt/paseo-image-viewer.git
cd paseo-image-viewer
npm install
npm run check          # typecheck + tests
paseo plugin install .  # run this checkout in your local Paseo
paseo plugin reload paseo-image-viewer   # after each change
paseo plugin logs paseo-image-viewer     # server output and compile errors
```

The layout follows Paseo's plugin conventions:

| Path | Runs in | Contents |
| --- | --- | --- |
| `index.server.ts`, `server/` | Daemon (Node) | File validation and reading, agent tools, the end-of-turn watcher, side panel state |
| `index.client.tsx`, `client/` | Paseo app (React Native) | Chat row, detail view, side panel, zoom and pan |
| `shared/` | Both | Zod contracts for RPCs, subscriptions and the chat row |
| `tests/` | Vitest | Unit tests for everything that does not need a running app |

[CONTRIBUTING.md](CONTRIBUTING.md) has the details, including how the pieces talk to each other.

## License

[MIT](LICENSE)
