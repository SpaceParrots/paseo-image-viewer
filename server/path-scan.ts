import { isImagePath } from "../shared/images";
import { isNetworkPath } from "./image-files";

/** Characters that end a path written without quotes. */
const DELIMITERS = /[\s"'`<>()[\]{},;|*?=]+/;

/** A path inside quotes or backticks, which may contain spaces. Bounded, so matching stays linear. */
const QUOTED_PATH = /(["'`])([^"'`\r\n]{1,1024})\1/g;

/** A string that is one path from start to end: it begins like a path and may contain spaces. */
const WHOLE_PATH = /^(?:[A-Za-z]:[\\/]|[\\/~.])[^\r\n]*$/;

/** Longer strings are payloads (base64, file dumps), not prose that mentions a path. */
const MAX_SCANNED_LENGTH = 200_000;
const MAX_PATH_LENGTH = 1024;

/** URLs and network shares: never a local file, and probing a share contacts another machine. */
function isRemote(candidate: string): boolean {
  return isNetworkPath(candidate) || /^[a-z][a-z0-9+.-]*:\/\//i.test(candidate);
}

/**
 * Cuts a label off the front of a token ("saved:out/a.png") while keeping a Windows drive letter
 * ("C:\a.png", "saved:C:\a.png").
 */
function afterLabel(token: string): string {
  const colon = token.lastIndexOf(":");
  if (colon === -1) return token;
  const isDrive = /^[A-Za-z]:[\\/]/.test(token.slice(colon - 1)) && (colon === 1 || token[colon - 2] === ":");
  return isDrive ? token.slice(colon - 1) : token.slice(colon + 1);
}

/** The image path in one unquoted token, if it holds one. */
function pathInToken(token: string): string | null {
  if (token.length > MAX_PATH_LENGTH) return null;
  // "https://host/a.png" must be judged whole, before the scheme is cut off as a label.
  if (isRemote(token)) return null;
  const candidate = afterLabel(token.replace(/[.,:!]+$/, ""));
  return isImagePath(candidate) ? candidate : null;
}

/**
 * Finds everything in `text` that looks like a path to an image file. The result may name files
 * that do not exist; the caller checks the disk. Runs in time linear in the length of `text`.
 */
export function findImagePaths(text: string): string[] {
  if (text.length > MAX_SCANNED_LENGTH) return [];
  const whole = text.trim();
  const candidates = [
    ...(whole.length <= MAX_PATH_LENGTH && WHOLE_PATH.test(whole) && isImagePath(whole) ? [whole] : []),
    ...Array.from(text.matchAll(QUOTED_PATH), (match) => match[2]).filter(isImagePath),
    ...text.split(DELIMITERS).flatMap((token) => pathInToken(token) ?? []),
  ];
  return [...new Set(candidates.filter((candidate) => !isRemote(candidate)))];
}

/** Collects every string nested anywhere inside a JSON-like value. */
export function collectStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(collectStrings);
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(collectStrings);
  return [];
}
