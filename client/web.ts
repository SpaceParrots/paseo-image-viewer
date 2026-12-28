import { Platform } from "react-native";

// This plugin typechecks without the DOM library. Declare only what this module uses.
interface KeyEvent {
  key: string;
  /** True for the events a held key keeps sending. */
  repeat: boolean;
  /** True while an input method is putting a character together; Escape then belongs to it. */
  isComposing: boolean;
  target: unknown;
  preventDefault(): void;
  stopImmediatePropagation(): void;
}
type KeyListener = (event: KeyEvent) => void;
interface KeyTarget {
  addEventListener(type: "keydown", listener: KeyListener): void;
  removeEventListener(type: "keydown", listener: KeyListener): void;
}
interface WheelEvent {
  deltaY: number;
  preventDefault(): void;
}
interface WheelTarget {
  addEventListener(type: "wheel", listener: (event: WheelEvent) => void, options: { passive: false }): void;
  removeEventListener(type: "wheel", listener: (event: WheelEvent) => void): void;
}
interface MouseEvent {
  clientX: number;
  clientY: number;
  preventDefault(): void;
}
interface ContextMenuTarget {
  addEventListener(type: "contextmenu", listener: (event: MouseEvent) => void): void;
  removeEventListener(type: "contextmenu", listener: (event: MouseEvent) => void): void;
}
interface Anchor {
  href: string;
  download: string;
  click(): void;
  remove(): void;
}
type Blob = { readonly type: string };
interface Picture {
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  decode(): Promise<void>;
}
interface Canvas {
  width: number;
  height: number;
  getContext(kind: "2d"): { drawImage(picture: Picture, x: number, y: number, width: number, height: number): void } | null;
  toBlob(callback: (blob: Blob | null) => void, type: string): void;
}
interface Popover {
  popover: string;
  style: { cssText: string };
  /** Missing in engines without the Popover API. */
  showPopover?(): void;
  remove(): void;
}
interface VisibilityObserver {
  observe(node: unknown): void;
  disconnect(): void;
}
declare const document: {
  createElement(tag: "a"): Anchor;
  createElement(tag: "img"): Picture;
  createElement(tag: "canvas"): Canvas;
  createElement(tag: "div"): Popover;
  body: { appendChild(node: Anchor | Popover): void };
};
declare const window: {
  addEventListener(type: "keydown" | "keyup", listener: KeyListener, capture: true): void;
  addEventListener(type: "blur", listener: () => void): void;
  removeEventListener(type: "keydown" | "keyup", listener: KeyListener, capture: true): void;
  removeEventListener(type: "blur", listener: () => void): void;
  ClipboardItem?: new (items: Record<string, Promise<Blob>>) => object;
  IntersectionObserver?: new (
    callback: (entries: readonly { isIntersecting: boolean }[]) => void,
    options: { rootMargin: string; scrollMargin: string },
  ) => VisibilityObserver;
};
declare const navigator: { clipboard?: { write?(items: object[]): Promise<void> } };

function consume(event: KeyEvent): void {
  event.preventDefault();
  event.stopImmediatePropagation();
}

/** True for text fields, which need the arrow keys themselves. */
function isEditable(target: unknown): boolean {
  if (target === null || typeof target !== "object") return false;
  const { tagName, isContentEditable } = target as { tagName?: string; isContentEditable?: boolean };
  return tagName === "INPUT" || tagName === "TEXTAREA" || isContentEditable === true;
}

let guards = 0;
let endGuard: (() => void) | null = null;

/** Puts up the invisible popover and watches Escape. Returns what takes it down again. */
function startGuard(): () => void {
  const shield = document.createElement("div");
  shield.popover = "manual";
  shield.style.cssText = "width:0;height:0;padding:0;border:0;pointer-events:none";
  document.body.appendChild(shield);
  shield.showPopover?.();

  let held = false;
  const stop = () => {
    window.removeEventListener("keydown", onDown, true);
    window.removeEventListener("keyup", onUp, true);
    window.removeEventListener("blur", onRelease);
    shield.remove();
    endGuard = null;
  };
  const onRelease = () => {
    held = false;
    if (guards === 0) stop();
  };
  const onDown = (event: KeyEvent) => {
    if (event.key === "Escape") held = true;
  };
  const onUp = (event: KeyEvent) => {
    if (event.key === "Escape") onRelease();
  };
  window.addEventListener("keydown", onDown, true);
  window.addEventListener("keyup", onUp, true);
  window.addEventListener("blur", onRelease);
  return () => {
    if (!held) stop();
  };
}

/**
 * Keeps Escape from stopping the running agent while something of this plugin covers the window,
 * and, if Escape closed it, until that key is released: a held key keeps firing. Call the
 * returned function when it closes.
 *
 * Paseo listens for Escape before any plugin can, so the key cannot be taken away from it. It
 * does leave Escape alone while an element of the Popover API is open, because plugins draw
 * their panels that way. A React Native modal is no such element, so an empty one is opened.
 */
export function guardEscape(): () => void {
  if (Platform.OS !== "web") return () => {};
  guards += 1;
  endGuard ??= startGuard();
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    guards -= 1;
    if (guards === 0) endGuard?.();
  };
}

/**
 * Calls `handler` for each key press in the desktop app and the browser. Return true to consume the key. Text fields keep their keys, except for Escape. Does
 * nothing on iOS and Android.
 */
export function onKeyDown(handler: (key: string) => boolean): () => void {
  if (Platform.OS !== "web") return () => {};
  const listener = (event: KeyEvent) => {
    const escape = event.key === "Escape";
    if (event.isComposing || (!escape && isEditable(event.target))) return;
    // One press closes one thing, however long it lasts.
    if (escape && event.repeat) return consume(event);
    if (handler(event.key)) consume(event);
  };
  window.addEventListener("keydown", listener, true);
  return () => window.removeEventListener("keydown", listener, true);
}

/**
 * Like `onKeyDown`, but only for keys pressed while the focus is inside `node`, which is what a
 * View's ref holds. The rest of the app keeps its keys.
 */
export function onKeyDownIn(node: unknown, handler: (key: string) => boolean): () => void {
  if (Platform.OS !== "web" || node === null || typeof node !== "object") return () => {};
  if (!("addEventListener" in node)) return () => {};
  const target = node as KeyTarget;
  const listener = (event: KeyEvent) => {
    if (event.isComposing || isEditable(event.target)) return;
    if (handler(event.key)) consume(event);
  };
  target.addEventListener("keydown", listener);
  return () => target.removeEventListener("keydown", listener);
}

/**
 * Calls `handler` once `node` is on screen or close to it. Where that cannot be observed, as on
 * iOS and Android, whose lists only mount what is near, it is called right away.
 */
export function onNearScreen(node: unknown, handler: () => void): () => void {
  const Observer = Platform.OS === "web" ? window.IntersectionObserver : undefined;
  if (!Observer || !node) {
    handler();
    return () => {};
  }
  const observer = new Observer(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      handler();
    },
    // The first margin does not reach into scrolling lists, which is where most images are.
    { rootMargin: "300px", scrollMargin: "300px" },
  );
  observer.observe(node);
  return () => observer.disconnect();
}

/**
 * Calls `handler` with the scroll direction (-1 up, 1 down) when the mouse wheel turns over
 * `node`, and keeps the page behind it from scrolling. `node` is what a View's ref holds, which
 * is a DOM element in the desktop app and the browser. Does nothing on iOS and Android.
 */
export function onWheel(node: unknown, handler: (direction: -1 | 1) => void): () => void {
  if (Platform.OS !== "web" || node === null || typeof node !== "object") return () => {};
  if (!("addEventListener" in node)) return () => {};
  const target = node as WheelTarget;
  const listener = (event: WheelEvent) => {
    if (event.deltaY === 0) return;
    event.preventDefault();
    handler(event.deltaY < 0 ? -1 : 1);
  };
  target.addEventListener("wheel", listener, { passive: false });
  return () => target.removeEventListener("wheel", listener);
}

/**
 * Calls `handler` with the pointer position when `node` is right-clicked, in place of the
 * browser's own menu. `node` is what a View's ref holds. Does nothing on iOS and Android.
 */
export function onContextMenu(node: unknown, handler: (point: { x: number; y: number }) => void): () => void {
  if (Platform.OS !== "web" || node === null || typeof node !== "object") return () => {};
  if (!("addEventListener" in node)) return () => {};
  const target = node as ContextMenuTarget;
  const listener = (event: MouseEvent) => {
    event.preventDefault();
    handler({ x: event.clientX, y: event.clientY });
  };
  target.addEventListener("contextmenu", listener);
  return () => target.removeEventListener("contextmenu", listener);
}

/** True where `saveAs` works: the desktop app and the browser. */
export const canSaveFiles = Platform.OS === "web";

/** Hands a data or blob URL to the browser's download handling under `fileName`. */
export function saveAs(url: string, fileName: string): void {
  if (!canSaveFiles) return;
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** Clipboards take PNG and nothing else, so every image is drawn once and exported as PNG. */
async function toPngBlob(uri: string): Promise<Blob> {
  const picture = document.createElement("img");
  picture.src = uri;
  await picture.decode();
  const canvas = document.createElement("canvas");
  // An SVG without a size of its own reports none.
  canvas.width = picture.naturalWidth || 1024;
  canvas.height = picture.naturalHeight || 1024;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This app cannot convert the image.");
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("This app cannot convert the image."))), "image/png"),
  );
}

/** True where `copyImage` works: the desktop app and the browser, on a secure connection. */
export function canCopyImages(): boolean {
  return Platform.OS === "web" && Boolean(window.ClipboardItem && navigator.clipboard?.write);
}

/**
 * Puts an image on the clipboard. Takes the promise of its data URI: browsers only allow this
 * during a click, so the clipboard has to be claimed before the image has arrived.
 */
export async function copyImage(uri: Promise<string>): Promise<void> {
  const Item = Platform.OS === "web" ? window.ClipboardItem : undefined;
  if (!Item || !navigator.clipboard?.write) throw new Error("Copying images is not available here.");
  await navigator.clipboard.write([new Item({ "image/png": uri.then(toPngBlob) })]);
}
