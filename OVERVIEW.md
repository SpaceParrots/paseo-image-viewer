Image viewer shows image files where you are working: in the chat, in a full-window detail view, and in a side panel that stays open next to the chat while you keep writing prompts.

## What it does

![A landing page and three logo variants with captions, shown in the chat](https://raw.githubusercontent.com/SpaceParrots/paseo-image-viewer/main/docs/screenshots/01-inline-gallery.png)

When an agent creates or changes an image during a turn, the image appears in the chat when the turn ends. Press it to open the detail view, where you can zoom with the mouse wheel, the buttons, a pinch or a double tap, and drag to pan. Escape closes the view, and the arrow keys or a swipe step through the other images of the same chat row.

Ask an agent to "open that image in Paseo" or "open it in the side panel" and it opens in the panel on the right. The chat stays usable beside it. The panel is a gallery of the images of the chat session you are working in: step through them, find one in a searchable grid of previews, and remove the ones you no longer need. You can also open the panel yourself: press **Open to the side** in the detail view, type `/image <path>` in the composer, or pick **Open image viewer** in the Command Center.

![The side panel with all images of the gallery as a grid of previews](https://raw.githubusercontent.com/SpaceParrots/paseo-image-viewer/main/docs/screenshots/02-side-panel-gallery.png)

When an agent overwrites an image, press **Compare** to see the new version against an earlier one: with a slider, side by side, or on top of each other. Any two images of a gallery can be compared too.

![The earlier and the current version of a landing page, compared with a slider](https://raw.githubusercontent.com/SpaceParrots/paseo-image-viewer/main/docs/screenshots/05-compare.png)

To say what should change, pin notes to spots on the image. **Add to chat** puts them into the message box as text with their pixel positions.

![Two numbered pins on an image, with a note for each below it](https://raw.githubusercontent.com/SpaceParrots/paseo-image-viewer/main/docs/screenshots/06-pins.png)

Right-click an image in the chat, or press the three-dot button in a viewer, for a menu with the file actions of Paseo's Files browser and more: copy the image or its path, reveal in the file manager, download, add to chat, rename, duplicate and delete. Images opened from the Files browser can open in this viewer too; Paseo asks once which viewer to use.

![The image menu opened from the three-dot button in the side panel](https://raw.githubusercontent.com/SpaceParrots/paseo-image-viewer/main/docs/screenshots/03-image-menu.png)

## How it works

An image is shown on its own when the agent mentioned its path during the turn and the file was created or modified while the turn was running. Images that were only read or listed are left out. At most six images are shown per turn.

Agents reach the viewer in two ways. With Paseo's agent tools enabled on the host, they get three tools, `show_image`, `show_images` and `open_image_panel`, which act immediately. On any host, they can also write a line such as `Open image in side panel: <path>` in their reply; the plugin acts on it when the turn ends.

The plugin adds its own rows to the chat and registers no timeline transformer, so it does not compete with plugins that restyle messages and tool calls.

## Setup

No settings, accounts or external tools. Works on macOS, Windows and Linux hosts with Paseo 0.18.2 or newer. The agent tools need Paseo's own agent tools setting to be on; everything else works without it.

## Data and limits

The daemon half of the plugin reads image files from the daemon machine's disk and sends them to your Paseo app. It accepts PNG, JPEG, GIF, WebP, AVIF, BMP and SVG files up to 20 MB, and only when the file's content matches its extension. It renames, duplicates or deletes an image only when you choose that from the image menu, and it can start the daemon machine's file manager to reveal a file. It makes no network requests.

One short paragraph is appended to each agent's system prompt to describe the two reply lines, and the three tool definitions are sent when tools are enabled. Both go to your agent provider as part of the session. Image contents are not sent to the provider by this plugin.

Chat rows store the file's path, name, size, pixel dimensions and modification time in the agent's timeline. The galleries are saved as lists of file paths in `plugin-data/paseo-image-viewer/galleries.json` inside the Paseo home. Copies of the gallery images, up to six versions of each and 500 MB in total, are kept in a `versions` folder next to it for comparing, and deleted when the image leaves every gallery. Images at web addresses are not fetched; the file has to be on a local disk of the daemon machine.

Built and maintained by [SpaceParrots](https://spaceparrots.de).
