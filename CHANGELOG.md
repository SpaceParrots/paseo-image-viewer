# Changelog

Notable changes to this project. Entries after 0.3.0 are generated from the commit messages by [release-please](https://github.com/googleapis/release-please). Versions follow [Semantic Versioning](https://semver.org/).

## [0.4.0](https://github.com/SpaceParrots/paseo-image-viewer/compare/v0.3.0...v0.4.0) (2026-12-28)


### Features

* add an icon for the plugin library ([77de89f](https://github.com/SpaceParrots/paseo-image-viewer/commit/77de89f3972fb04cf278a11a0e7a519c250fa2a3))
* add the show_images tool with a caption per image ([944a843](https://github.com/SpaceParrots/paseo-image-viewer/commit/944a843c2d41bec2d69e7470f9faef8743d63c1f))
* compare versions, pin notes and browse images in a grid ([22accd8](https://github.com/SpaceParrots/paseo-image-viewer/commit/22accd8b345bfb8cc2a5472b258fc5a10b8db4fd))
* compare versions, pin notes and browse images in a grid ([944a843](https://github.com/SpaceParrots/paseo-image-viewer/commit/944a843c2d41bec2d69e7470f9faef8743d63c1f))
* copy the image itself, step with arrow keys, pinch and swipe ([944a843](https://github.com/SpaceParrots/paseo-image-viewer/commit/944a843c2d41bec2d69e7470f9faef8743d63c1f))
* pin notes to an image and add them to the chat ([944a843](https://github.com/SpaceParrots/paseo-image-viewer/commit/944a843c2d41bec2d69e7470f9faef8743d63c1f))
* plugin icon and automated npm releases ([38fae1d](https://github.com/SpaceParrots/paseo-image-viewer/commit/38fae1db41d4bfdeebc4ffb7cf19aaf90b2cd807))
* show a soft checkerboard behind transparent images ([944a843](https://github.com/SpaceParrots/paseo-image-viewer/commit/944a843c2d41bec2d69e7470f9faef8743d63c1f))
* show the gallery as a searchable grid, also across the workspace ([944a843](https://github.com/SpaceParrots/paseo-image-viewer/commit/944a843c2d41bec2d69e7470f9faef8743d63c1f))


### Bug Fixes

* keep Escape in the viewer from interrupting the running agent ([944a843](https://github.com/SpaceParrots/paseo-image-viewer/commit/944a843c2d41bec2d69e7470f9faef8743d63c1f))
* load previews only when needed and scale large PNGs down ([944a843](https://github.com/SpaceParrots/paseo-image-viewer/commit/944a843c2d41bec2d69e7470f9faef8743d63c1f))
* report the size of rotated JPEGs the way they are shown ([944a843](https://github.com/SpaceParrots/paseo-image-viewer/commit/944a843c2d41bec2d69e7470f9faef8743d63c1f))

## [0.3.0] - 2026-12-02

### Changed

- Every chat session has its own gallery. The side panel shows the gallery of the session you are working in, and a row of pills switches to the galleries of other sessions in the workspace. In 0.2.0 one gallery collected the images of the whole workspace.
- A gallery holds up to 50 images, down from 200.
- Archiving a chat removes its gallery. Files stay on disk.
- Galleries saved by 0.2.0 are not carried over.

## [0.2.0] - 2026-12-02

### Added

- The side panel is a gallery of the workspace's images, one entry per file path: previous and next buttons, a position counter, a list to jump between images, and a button to remove an image from the gallery.
- Galleries survive daemon restarts. They are saved in `plugin-data/paseo-image-viewer/galleries.json` inside the Paseo home.
- Image menu with the file actions of Paseo's Files browser: open to the side, copy path, copy relative path, reveal in the file manager, download, add to chat, rename, duplicate and delete. Open it with a right-click or long press on an image in the chat, or with the three-dot button in the detail view, the side panel and the file tab.
- File tab: images opened from Paseo's Files browser can open in this viewer ("Open with").
- Tooltips on the icon buttons, and the full path as a tooltip on the file name.

### Changed

- Images shown in the chat are added to the gallery without changing what the side panel shows.
- The gallery lists images oldest first and holds up to 200 per workspace. The strip of recent images is gone.
- "Open in side panel" is now called "Open to the side", as in Paseo's Files browser.

### Security

- The plugin can now rename, duplicate and delete image files and start the file manager of the daemon machine, each only on request from the app. See [SECURITY.md](SECURITY.md).

## [0.1.0] - 2026-12-02

First release.

### Added

- Chat rows for images an agent created or changed during a turn.
- Detail view with zoom, pan and keyboard navigation.
- Side panel that shows an image next to the chat, with a strip of recent images.
- Agent tools `show_image` and `open_image_panel`.
- Reply lines `Show image in chat: <path>` and `Open image in side panel: <path>` for hosts without agent tools.
- `/image [path]` slash command and an "Open image viewer" Command Center item.

[0.3.0]: https://github.com/SpaceParrots/paseo-image-viewer/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/SpaceParrots/paseo-image-viewer/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/SpaceParrots/paseo-image-viewer/releases/tag/v0.1.0
