# Image viewer for Paseo

A [Paseo](https://paseo.sh) plugin that puts images where you are working: in the chat, in a full-window detail view, and in a side panel that stays open next to the chat while you keep writing prompts.

[![CI](https://github.com/SpaceParrots/paseo-image-viewer/actions/workflows/ci.yml/badge.svg)](https://github.com/SpaceParrots/paseo-image-viewer/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Built and maintained by [SpaceParrots](https://spaceparrots.de).

![A landing page and three logo variants with captions, shown in the chat](docs/screenshots/01-inline-gallery.png)

## What you get

- **Images in the chat.** When an agent creates or changes an image during a turn, it appears in the chat when the turn ends. You do not have to ask.
- **A detail view.** Press an image in the chat to see it over the whole window. Zoom with the mouse wheel, the buttons, a pinch or a double tap, and drag to pan. Swipe or use the arrow keys for the next image.
- **Before and after.** When an agent overwrites an image, compare the new version with the earlier ones: with a slider, side by side, or on top of each other. You can also compare any two images of a gallery.
- **Pins.** Press a spot on an image, write what should change there, and put all notes with their pixel positions into the message box.
- **A side panel that is a gallery.** Say "open that image in Paseo" and the agent opens it in the panel on the right. The chat stays usable, so you can look at the image and write the next prompt at the same time. The panel collects the images of the chat session you are working in: step through them, find one in a searchable grid of previews, and remove the ones you no longer need.
- **A menu on every image.** Right-click an image in the chat, or press the three-dot button in a viewer, for the file actions you know from Paseo's Files browser: copy the image or its path, reveal in the file manager, download, add to chat, rename, duplicate, delete.
- **An "Open with" choice in the Files browser.** Images you open from Paseo's Files browser can open in this viewer.
- **No fight with other chat plugins.** The plugin adds its own rows to the chat and leaves every other row alone. It works alongside beautiful-chat and similar plugins that restyle the timeline. [Why this matters](#works-with-other-chat-plugins).

## Install

```bash
paseo plugin add git:SpaceParrots/paseo-image-viewer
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
| "Show me three variants of the logo" | The agent can put several images in one row, each with its own caption. |
| "Open the chart in Paseo" / "open it in the side panel" | The image opens in the side panel on the right. |

### Do it yourself

| Action | Result |
| --- | --- |
| Press an image in the chat | Opens the detail view. |
| Right-click an image in the chat (long press on touch screens) | Opens the image menu. |
| **Open to the side** in the detail view or the menu | Moves the image to the side panel and closes the detail view. |
| Open an image in Paseo's Files browser | Paseo asks once which viewer to use. Pick **Image viewer** to open it in this plugin's file tab. |
| `/image path/to/file.png` in the composer | Opens that file in the side panel. Relative paths resolve against the agent's working directory. |
| `/image` | Opens the side panel as it is. |
| Command Center → **Open image viewer** | Opens the side panel. |

The viewer is also an entry in the **+** menu of the workspace tabs:

![The + menu of the workspace tabs with the Image viewer entry](docs/screenshots/04-new-tab-menu.png)

### The gallery

Every chat session has its own gallery: the images that appeared in that chat or were opened from it, oldest first, one entry per file path. An image that is written again keeps its place and shows the new version.

The side panel shows one gallery at a time. It turns to a session when you send a prompt there or open an image from it. When other sessions of the workspace have images too, a row of pills at the top of the panel names them; press one to look at that gallery. Images you add from the Files browser with **Add to gallery** join the gallery on display.

| Control | Effect |
| --- | --- |
| **‹** **›** | Previous or next image. The card between them shows the position, for example "3 of 12". |
| The card with the file name | Opens all images as a grid or a list of previews. Press one to jump to it, or **×** to remove it. Hover the card to see the full path. |
| **Search images**, **Sort** | Finds images by any part of their path, and sorts by gallery order, date, name or file size. |
| **This chat** / **All chats in this workspace** | Shown when other chats of the workspace have images too: picks from all of them at once. |
| **Copy path** | Copies the full path of the image on display. |
| **Remove from gallery** | Takes the image out of the gallery. The file stays on disk. |
| **⋯** | Opens the image menu. |

![The side panel with all images of the gallery as a grid of previews](docs/screenshots/02-side-panel-gallery.png)

A gallery holds up to 50 images; beyond that the oldest leave it. Galleries survive daemon restarts, and files that no longer exist, or cannot be read, are dropped when the daemon starts. Archiving a chat removes its gallery. The files stay on disk in every case.

### Compare

Press **Compare** in the bar below a large image. On the left is what the image is compared with: its latest earlier version if there is one, otherwise the image before it. Press the name at the top to choose another version or another image. Zooming and dragging moves both sides together.

![The earlier and the current version of a landing page, compared with a slider](docs/screenshots/05-compare.png)

The plugin keeps up to six versions of each image that is in a gallery. A version is kept when the image appears in the chat or is opened, so an image that was never shown before the agent changed it has no "before".

### Pins

Press **Pin notes to the image** in the same bar, then press the spots you want to talk about and write a note for each. **Add to chat** puts them into the message box as text, for example:

```text
Feedback on /work/landing.png (1200 × 800 px, measured from the top left):
1. At x 300, y 400: Make this calmer
```

![Two numbered pins on an image, with a note for each below it](docs/screenshots/06-pins.png)

You can edit the text before you send it. The image itself is not attached; the agent reads it from its path.

### The image menu

![The image menu opened from the three-dot button in the side panel](docs/screenshots/03-image-menu.png)

| Entry | Effect |
| --- | --- |
| Open to the side | Opens the image in the side panel. |
| Copy image | Puts the image on the clipboard, as PNG. Desktop app and browser only. |
| Copy path / Copy relative path | The relative path starts at the workspace folder, or at the agent's working directory for images in a chat. It is offered only for images inside that folder. |
| Reveal in Explorer / Reveal in Finder / Open containing folder | Shows the file in the file manager **of the machine the daemon runs on**. |
| Download | Saves a copy through the app. Desktop app and browser only. |
| Add to chat | Inserts the path into the composer. |
| Rename | Renames the file inside its folder. The extension stays. |
| Duplicate | Creates "name copy.png" next to the file. |
| Remove from gallery | Side panel only. The file stays on disk. |
| Delete | Deletes the file from disk after a confirmation. This cannot be undone. |

Rename, duplicate and delete never overwrite another file.

### Keys and gestures

| Where | Input | Effect |
| --- | --- | --- |
| Detail view | `Esc` | End the comparison, or close. The running agent is not interrupted. |
| Detail view | `←` `→` | Previous or next image of the same chat row |
| Side panel | `←` `→` | Previous or next image, after a click into the panel |
| Any large view | Mouse wheel or pinch | Zoom in or out |
| Any large view | Swipe sideways | Previous or next image, while the image fits the view |
| Any large view | Double click or double tap | Switch between fit and 100% (200% for small images) |
| Any large view | Drag | Pan, once the image is larger than the view |

## How agents open images

There are two routes from an agent to the viewer. You do not have to choose; the plugin offers both and the agent uses what it has.

**Agent tools.** The plugin gives every agent three tools: `show_image`, `show_images` for several images with a caption each, and `open_image_panel`. Tools act immediately, in the middle of a turn. Plugin tools follow Paseo's own agent tools setting, so they only reach agents when that setting is on. In recent Paseo versions it is on by default (**Settings → Host → Tools & prompts → Enable tools**). In Paseo 0.18.2 it is off by default, and you can turn it on with:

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
- Chat rows are a record of what was shown. After you rename or delete a file, older rows still point at the old path and show a message instead of the image.
- Paseo's built-in image viewer cannot be opened from a plugin in Paseo 0.18.2. The plugin joins the Files browser as an "Open with" choice instead.
- Tooltips and right-click need a pointer. On touch screens, long-press an image in the chat for its menu.
- Previews of PNG files over 512 KB are scaled down before they are sent to the app. Smaller files, other formats and interlaced PNGs are sent at full size also for previews, but only once they are about to be seen.
- Paseo does not tell a plugin which chat is on screen. The panel follows the chat you last sent a prompt in or opened an image from; after merely switching tabs, use the pills to change the gallery.
- If the same workspace is open in several app windows or devices, a request to open the side panel opens it in all of them.
- The file has to be on a local disk of the machine that runs the daemon. Images at `http(s)` URLs are not fetched, and network shares (`\\host\share\…`) are refused.
- On iOS and Android, formats the platform cannot decode (SVG, and AVIF on older systems) show a message instead of the image.

## Privacy and security

- **What it reads.** The daemon half reads image files from the daemon machine's disk when the app asks for them. It accepts a path only if the extension is one of the supported image formats *and* the file's first bytes match that format, so the image RPC cannot be used to read a text file that was renamed to `.png`. Within those checks it reads any image the daemon's user can read: every app connected to your daemon is trusted to ask for images by path, the same way it is trusted to run agents.
- **What it changes on disk.** Only what you ask for through the image menu: rename, duplicate and delete. Each of them passes the same image check first, stays inside the file's folder and never overwrites another file. **Reveal** starts the file manager of the daemon machine. Nothing in the plugin does any of this on its own, and agents have no tool for it.
- **Where image data goes.** From the daemon to your Paseo app, over the connection Paseo already uses. Nowhere else. The plugin makes no network requests and has no telemetry.
- **What it sends to your agent provider.** One short paragraph is appended to each agent's system prompt (the note about directive lines, under 200 tokens), and the three tool definitions when tools are enabled. Tool results are one line of text such as "Showing chart.png in the chat." Image contents are not sent to the provider by this plugin.
- **What it stores.** Chat rows are stored by Paseo in the agent's timeline and contain the file's path, name, size, pixel dimensions and modification time. The galleries are saved as a list of file paths per chat session in `plugin-data/paseo-image-viewer/galleries.json` inside the Paseo home (`~/.paseo` unless `PASEO_HOME` says otherwise). Copies of the gallery images, up to six versions of each and 500 MB in total, are kept in the `versions` folder next to it, so that they can be compared after an agent overwrites them. They are deleted when the image leaves every gallery, which includes removing it, deleting it through the image menu and archiving the chat. Nothing else is persisted.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Development

```bash
git clone https://github.com/SpaceParrots/paseo-image-viewer.git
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
| `index.server.ts`, `server/` | Daemon (Node) | File validation and reading, file actions, agent tools, the end-of-turn watcher, the galleries, thumbnails and kept versions |
| `index.client.tsx`, `client/` | Paseo app (React Native) | Chat row, detail view, gallery panel, file tab, image menu, zoom and pan, compare, pins |
| `shared/` | Both | Zod contracts for RPCs, subscriptions and the chat row |
| `tests/` | Vitest | Unit tests for everything that does not need a running app |

[CONTRIBUTING.md](CONTRIBUTING.md) has the details, including how the pieces talk to each other.

## License

[MIT](LICENSE)
