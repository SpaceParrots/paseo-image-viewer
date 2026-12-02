/** Windows paths compare without case; a drive letter or a backslash gives them away. */
function isWindowsPath(path: string): boolean {
  return /^[A-Za-z]:/.test(path) || path.includes("\\");
}

function comparable(path: string): string {
  const slashed = path.replaceAll("\\", "/").replace(/\/+$/, "");
  return isWindowsPath(path) ? slashed.toLowerCase() : slashed;
}

/**
 * `path` as seen from the folder `base`, or null when it lies outside of it. Keeps the separators
 * of `path`.
 */
export function relativePath(path: string, base: string): string | null {
  const folder = comparable(base);
  if (folder === "" || !comparable(path).startsWith(`${folder}/`)) return null;
  return path.slice(folder.length + 1);
}
