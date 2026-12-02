import { Platform } from "react-native";

// This plugin typechecks without the DOM library. Declare only what this module uses.
interface KeyEvent {
  key: string;
  preventDefault(): void;
}
interface WheelEvent {
  deltaY: number;
  preventDefault(): void;
}
interface WheelTarget {
  addEventListener(type: "wheel", listener: (event: WheelEvent) => void, options: { passive: false }): void;
  removeEventListener(type: "wheel", listener: (event: WheelEvent) => void): void;
}
declare const window: {
  addEventListener(type: "keydown", listener: (event: KeyEvent) => void): void;
  removeEventListener(type: "keydown", listener: (event: KeyEvent) => void): void;
};

/**
 * Calls `handler` for each key press in the desktop app and the browser. Return true to consume
 * the key. Does nothing on iOS and Android.
 */
export function onKeyDown(handler: (key: string) => boolean): () => void {
  if (Platform.OS !== "web") return () => {};
  const listener = (event: KeyEvent) => {
    if (handler(event.key)) event.preventDefault();
  };
  window.addEventListener("keydown", listener);
  return () => window.removeEventListener("keydown", listener);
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
