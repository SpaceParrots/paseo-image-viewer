# Security

## Reporting a vulnerability

Please report security problems privately, not in a public issue.

Use GitHub's private reporting: open the repository's **Security** tab and choose **Report a vulnerability**, or go directly to <https://github.com/SpaceParrots/paseo-image-viewer/security/advisories/new>.

Include what you found, how to reproduce it, and which version of the plugin and of Paseo you used. You can expect a first answer within a week. Once a fix is released, the advisory is published and you are credited, unless you prefer not to be.

## Supported versions

Fixes are made on the latest release only.

## What the plugin can do

Paseo plugins are not sandboxed. The daemon half of this plugin runs as a normal Node process with the permissions of the user who runs the Paseo daemon. Knowing what it is meant to do makes it easier to judge a report:

- It reads files from the daemon machine's local disks, and only files that have a supported image extension, are at most 20 MB, and whose first bytes match the format of the extension. Network shares and Windows device paths are refused before the file system is touched.
- Any app connected to the daemon can ask for such an image by path. That is by design: those apps can already run agents on the machine.
- It renames, duplicates and deletes files only when the app asks for it through the image menu, and only files that pass the same image check. A rename stays inside the file's folder, and neither rename nor duplicate overwrites an existing file.
- It starts one other program: the file manager of the daemon machine (`explorer.exe`, `open` or `xdg-open`), to reveal an image on request.
- It writes one file of its own: the list of gallery paths, at `plugin-data/paseo-image-viewer/galleries.json` inside the Paseo home.
- It makes no network requests.
- Paths come from four places: agents (tool calls and reply lines), the person using the app (`/image`, the Files browser), chat rows the plugin wrote earlier, and the saved galleries.
- Agents can show images. They have no tool that renames, deletes or reveals a file.

Things worth reporting include: a way to make the plugin return, change or delete a file that is not an image, a way to make a file action leave the file's folder or overwrite another file, a way to run a program other than the file manager, a way to make it block or crash the daemon, and anything that lets image content run code in the app.
