import { spawn } from "node:child_process";
import { constants } from "node:fs";
import { copyFile, link, rename, stat, unlink } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import type { ImageRef } from "../shared/images";
import { ImageFileError, describeImage } from "./image-files";

/**
 * The file actions of the image menu. Each one starts from `describeImage`, so it only ever
 * touches a local file that really is an image, and none of them overwrites an existing file.
 */

const FORBIDDEN_IN_NAMES = /[\\/:*?"<>|\u0000-\u001f]/;
const MAX_COPIES = 99;

function errorCode(error: unknown): string | undefined {
  return error instanceof Error ? (error as NodeJS.ErrnoException).code : undefined;
}

/** True when both paths name one file, as "a.png" and "A.png" do on case-insensitive disks. */
async function isSameFile(first: string, second: string): Promise<boolean> {
  try {
    const [a, b] = await Promise.all([stat(first, { bigint: true }), stat(second, { bigint: true })]);
    return a.dev === b.dev && a.ino === b.ino;
  } catch {
    return false;
  }
}

/**
 * Moves a file to a name that must be free. The new name is claimed in one step, so a file that
 * appears there in the meantime is never replaced, which a plain rename would do.
 */
async function moveWithoutOverwriting(source: string, target: string): Promise<void> {
  try {
    await link(source, target);
  } catch (error) {
    if (errorCode(error) === "EEXIST") throw error;
    // Disks without hard links (FAT, some network mounts): copy instead, still refusing to replace.
    await copyFile(source, target, constants.COPYFILE_EXCL);
  }
  await unlink(source);
}

/** The new file name for a rename. The extension is kept; typing the name without it is fine. */
export function renamedFileName(currentName: string, requested: string): string {
  const name = requested.trim();
  const extension = extname(currentName);
  if (name === "" || name === "." || name === "..") throw new ImageFileError("Enter a file name.");
  if (FORBIDDEN_IN_NAMES.test(name)) {
    throw new ImageFileError('A file name cannot contain \\ / : * ? " < > |');
  }
  const typedExtension = extname(name);
  if (typedExtension === "") return `${name}${extension}`;
  if (typedExtension.toLowerCase() !== extension.toLowerCase()) {
    throw new ImageFileError(`Keep the ${extension} extension; renaming does not convert the image.`);
  }
  return name;
}

/** Renames an image inside its folder and returns it under its new path. */
export async function renameImage(path: string, requestedName: string): Promise<ImageRef> {
  const image = await describeImage(path, null);
  const name = renamedFileName(image.name, requestedName);
  if (name === image.name) return image;
  const target = join(dirname(image.path), name);
  if (await isSameFile(image.path, target)) {
    // "a.png" to "A.png" on a case-insensitive disk: one file, so there is nothing to overwrite.
    await rename(image.path, target);
  } else {
    try {
      await moveWithoutOverwriting(image.path, target);
    } catch (error) {
      if (errorCode(error) === "EEXIST") throw new ImageFileError(`${name} already exists in this folder.`);
      throw error;
    }
  }
  return describeImage(target, null);
}

/** "chart.png" becomes "chart copy.png", then "chart copy 2.png", and so on. */
export function copyFileName(name: string, attempt: number): string {
  const extension = extname(name);
  const stem = basename(name, extension);
  return `${stem} copy${attempt > 1 ? ` ${attempt}` : ""}${extension}`;
}

/** Copies an image next to itself under the first free "copy" name. */
export async function duplicateImage(path: string): Promise<ImageRef> {
  const image = await describeImage(path, null);
  for (let attempt = 1; attempt <= MAX_COPIES; attempt += 1) {
    const target = join(dirname(image.path), copyFileName(image.name, attempt));
    try {
      await copyFile(image.path, target, constants.COPYFILE_EXCL);
      return await describeImage(target, null);
    } catch (error) {
      if (errorCode(error) !== "EEXIST") throw error;
    }
  }
  throw new ImageFileError(`There are already ${MAX_COPIES} copies of ${image.name}.`);
}

/** Deletes an image from disk for good and returns what it was. */
export async function deleteImage(path: string): Promise<ImageRef> {
  const image = await describeImage(path, null);
  await unlink(image.path);
  return image;
}

interface RevealCommand {
  command: string;
  args: string[];
  /** Windows only: pass the arguments exactly as written, without Node's quoting. */
  verbatim: boolean;
}

/** The command that shows a file in the platform's file manager. */
export function revealCommand(
  path: string,
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv = process.env,
): RevealCommand {
  switch (platform) {
    case "win32": {
      // Explorer parses its own command line: the path is quoted here and must not be re-quoted.
      // Windows file names cannot contain a quote; refusing one keeps that from ever mattering.
      if (path.includes('"')) throw new ImageFileError("Cannot reveal a path that contains a quote.");
      const explorer = env.SystemRoot ? join(env.SystemRoot, "explorer.exe") : "explorer.exe";
      return { command: explorer, args: [`/select,"${path}"`], verbatim: true };
    }
    case "darwin":
      return { command: "open", args: ["-R", path], verbatim: false };
    default:
      // No common way to select a file on Linux desktops; open its folder.
      return { command: "xdg-open", args: [dirname(path)], verbatim: false };
  }
}

/** Shows an image in the file manager of the machine the daemon runs on. */
export async function revealImage(path: string): Promise<void> {
  const image = await describeImage(path, null);
  const { command, args, verbatim } = revealCommand(image.path, process.platform);
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { detached: true, stdio: "ignore", windowsVerbatimArguments: verbatim });
    child.once("error", (error) => reject(new ImageFileError(`Could not open the file manager: ${error.message}`)));
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}
