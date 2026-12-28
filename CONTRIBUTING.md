# Contributing

Bug reports, ideas and pull requests are welcome. This is a small project maintained in spare time, so the most helpful contributions are focused ones.

## Before you start

- For a bug, open an issue with what you did, what you expected and what happened. The output of `paseo plugin logs paseo-image-viewer` and your Paseo version help a lot.
- For a feature, open an issue first. It saves you from building something that does not fit.
- For a security problem, do not open an issue. See [SECURITY.md](SECURITY.md).

## Setup

You need Node 22 or newer and a local Paseo (0.18.2 or newer).

```bash
git clone https://github.com/SpaceParrots/paseo-image-viewer.git
cd paseo-image-viewer
npm install
npm run check
paseo plugin install .
```

After a change, reload the plugin and look at the log. Compile errors show up there:

```bash
paseo plugin reload paseo-image-viewer
paseo plugin logs paseo-image-viewer
```

## How the pieces fit

Paseo compiles and runs the two halves of a plugin separately. They can only share what is in `shared/`.

```text
agent ── show_image(s) / open_image_panel ┐
agent reply ── directive lines ──────────┤
turn ends ── files changed in the turn ──┤
                                         ▼
                    daemon half (server/)
                    ├─ image-files.ts    resolve, validate and read a file
                    ├─ image-format.ts   magic bytes and pixel size from the header
                    ├─ turn-watcher.ts   what to show when a turn ends
                    ├─ path-scan.ts      find image paths in text
                    ├─ directives.ts     the reply lines and the agent instructions
                    ├─ png-thumbnail.ts  scale PNGs down with nothing but zlib
                    ├─ agent-tools.ts    the three tools
                    ├─ chat-rows.ts      append a row to the chat
                    ├─ viewer-store.ts   the gallery of each chat session
                    ├─ gallery-file.ts   save and load the galleries
                    ├─ version-store.ts  copies of gallery images, to compare with
                    └─ file-actions.ts   rename, duplicate, delete, reveal
                                         │
        timeline row (image-row)         │  subscriptions: viewer.state, viewer.requests
        RPC: image.*, viewer.show,       │
        gallery.*, host.info,            │
        file.*                           │
                                         ▼
                    app half (client/)
                    ├─ image-row.tsx       the chat row
                    ├─ lightbox.tsx        the detail view
                    ├─ viewer-panel.tsx    the side panel (gallery header and browser)
                    ├─ gallery-browser.tsx  all images as a grid or list, with search
                    ├─ session-switcher.tsx  pick the gallery of another chat
                    ├─ file-panel.tsx      the viewer as a tab of the Files browser
                    ├─ image-menu.tsx      the image menu and its dialogs
                    ├─ menu.tsx, controls.tsx, dialogs.tsx   popup menu, tooltips, dialogs
                    ├─ image-stage.tsx     load one image and show it large, or compared
                    ├─ compare-view.tsx    two images: slider, side by side, overlay
                    ├─ pinnable-image.tsx  the large view with pins (pins.ts, pin-notes.tsx)
                    ├─ zoomable-image.tsx  one image with zoom and gestures
                    ├─ preview.tsx         small views, loaded when they come into sight
                    ├─ use-zoom.ts         zoom and pan state
                    ├─ use-image.ts        fetch image data (image-cache.ts keeps it, queue.ts paces previews)
                    ├─ geometry.ts         layout math without React
                    └─ web.ts              keyboard, wheel, right-click, clipboard and download, desktop and browser only
```

Five rules keep the plugin predictable:

1. **No timeline transformers.** Paseo gives each chat item to the first transformer that claims it. A transformer here would break, or be broken by, plugins that restyle the chat. Image rows are appended from the daemon as plugin-owned items.
2. **The daemon decides what is an image.** Every path goes through `describeImage`, which checks the extension, the size and the file's first bytes. The app never gets bytes that did not pass it.
3. **File actions start from `describeImage` too, and only people trigger them.** Rename, duplicate, delete and reveal are RPCs behind the image menu. Do not expose them as agent tools, and do not let one overwrite an existing file.
4. **Web-only APIs live in `client/web.ts`.** The project typechecks without the DOM library, because the same client code runs on iOS and Android. Guard with `Platform.OS === "web"`.
5. **Every modal calls `useEscapeGuard`.** Paseo stops the running agent on Escape and hears the key before any plugin does. The guard is what tells it that the key is not meant for it.

## Code style

- TypeScript in strict mode. No `any`, no non-null assertions.
- Small files with one job. If a file needs a section comment, it probably wants to be two files.
- Do not mutate values that were handed out; return new ones. Local `Map` and `Set` containers inside a factory are fine.
- Comments say why, or state a contract. They do not narrate the code.
- Logic that can run without React or the daemon goes into a plain module and gets a test.

## Tests

```bash
npm test
```

Tests live in `tests/` and run under Vitest. They cover the daemon half and the layout math. Tests that touch the disk use a temporary directory and set file modification times explicitly; do not rely on the clock.

The React components have no automated tests. If you change them, check the chat row (one image, several images, a missing file), the detail view, the gallery panel and its grid, comparing, pins, the image menu and its dialogs by hand, in a dark and a light theme, and say in the pull request what you checked.

## Pull requests

- One topic per pull request.
- `npm run check` passes.
- [Conventional Commits](https://www.conventionalcommits.org/) for commit messages: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`.
- Do not edit `CHANGELOG.md` or the version by hand; see [Releases](#releases).
- Update `README.md` and `OVERVIEW.md` when behaviour changes. `OVERVIEW.md` is the page Paseo's plugin registry shows; it must not contain install commands.

## Releases

Releases are made by the [release-please](https://github.com/googleapis/release-please) CLI in `.github/workflows/release.yml`.

1. Every push to `main` updates one open release pull request with the next version and the changelog, both derived from the commit messages. `fix:` raises the patch version, `feat:` the minor version. Before 1.0.0 a breaking change (`feat!:` or a `BREAKING CHANGE:` footer) also raises only the minor version.
2. Merging that pull request tags the release, creates the GitHub release and publishes the package to npm.

If publishing fails, fix the cause and run the workflow again. It publishes the current release when npm does not have it yet.

The icon Paseo's plugin library shows is `assets/icon.png` (512 × 512), exported from `assets/icon.svg`. The library accepts only PNG, so export it again after a change.

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE).
