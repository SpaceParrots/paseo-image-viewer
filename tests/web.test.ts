import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
const { guardEscape, onKeyDown, onKeyDownIn, onNearScreen } = await import("../client/web");

function key(name: string, { type = "keydown", repeat = false } = {}): Event {
  return Object.assign(new Event(type, { cancelable: true }), { key: name, repeat, isComposing: false });
}

/** A window that calls capturing listeners first, which browsers do and Node's EventTarget does not. */
class FakeWindow {
  private readonly phases = { capture: new EventTarget(), bubble: new EventTarget() };
  private phase = (capture?: boolean) => (capture ? this.phases.capture : this.phases.bubble);

  addEventListener(type: string, listener: (event: Event) => void, capture?: boolean) {
    this.phase(capture).addEventListener(type, listener);
  }
  removeEventListener(type: string, listener: (event: Event) => void, capture?: boolean) {
    this.phase(capture).removeEventListener(type, listener);
  }
  press(event: Event) {
    let stopped = false;
    const stop = event.stopImmediatePropagation.bind(event);
    event.stopImmediatePropagation = () => {
      stopped = true;
      stop();
    };
    this.phases.capture.dispatchEvent(event);
    if (!stopped) this.phases.bubble.dispatchEvent(event);
  }
}

/** Stands for Paseo, which stops the running agent on Escape. */
const paseo = vi.fn();
let page: FakeWindow;
let openPopovers: Set<object>;

function fakeDocument() {
  return {
    body: { appendChild: () => {} },
    createElement: () => {
      const element = {
        style: {},
        showPopover: () => openPopovers.add(element),
        remove: () => openPopovers.delete(element),
      };
      return element;
    },
  };
}

beforeEach(() => {
  page = new FakeWindow();
  openPopovers = new Set();
  vi.stubGlobal("window", page);
  vi.stubGlobal("document", fakeDocument());
  paseo.mockClear();
  // Like Paseo's own listener: there first, in the capture phase, blind to Escape while a popover is open.
  const listen = (event: Event) => {
    const { key } = event as unknown as { key: string };
    if (key !== "Escape" || openPopovers.size === 0) paseo(key);
  };
  page.addEventListener("keydown", listen, true);
});
afterEach(() => {
  // The guard outlives a test that never released the key.
  page.press(key("Escape", { type: "keyup" }));
  vi.unstubAllGlobals();
});

describe("Escape", () => {
  /** As the lightbox does it: closing takes the listener away. */
  function openLightbox() {
    const release = guardEscape();
    const close = vi.fn(() => {
      stop();
      release();
    });
    const stop = onKeyDown((name) => {
      if (name !== "Escape") return false;
      close();
      return true;
    });
    return close;
  }

  it("closes once and never reaches the app while it is held", () => {
    const close = openLightbox();
    page.press(key("Escape"));
    for (let count = 0; count < 5; count += 1) page.press(key("Escape", { repeat: true }));
    expect(close).toHaveBeenCalledOnce();
    expect(paseo).not.toHaveBeenCalled();
  });

  it("is the app's again after the key was released", () => {
    openLightbox();
    page.press(key("Escape"));
    page.press(key("Escape", { type: "keyup" }));
    page.press(key("Escape"));
    expect(paseo).toHaveBeenCalledOnce();
  });

  it("is the app's again right away when something else closed the lightbox", () => {
    const release = guardEscape();
    release();
    release();
    page.press(key("Escape"));
    expect(paseo).toHaveBeenCalledOnce();
  });

  it("stays guarded while a dialog closes on top of an open lightbox", () => {
    const releaseLightbox = guardEscape();
    const releaseDialog = guardEscape();
    page.press(key("Escape"));
    releaseDialog();
    page.press(key("Escape", { type: "keyup" }));
    page.press(key("Escape"));
    expect(paseo).not.toHaveBeenCalled();
    releaseLightbox();
  });

  it("held since before the lightbox opened does not close it", () => {
    const close = openLightbox();
    page.press(key("Escape", { repeat: true }));
    expect(close).not.toHaveBeenCalled();
    expect(paseo).not.toHaveBeenCalled();
  });
});

describe("keys", () => {
  it("that are not handled go on to the app", () => {
    onKeyDown(() => false);
    page.press(key("a"));
    expect(paseo).toHaveBeenCalledWith("a");
  });

  it("stay with text fields", () => {
    const field = Object.assign(new EventTarget(), { tagName: "TEXTAREA" });
    const handler = vi.fn(() => true);
    onKeyDownIn(field, handler);
    field.dispatchEvent(key("ArrowLeft"));
    expect(handler).not.toHaveBeenCalled();
  });

  it("inside an area are handled there until it is left", () => {
    const area = new EventTarget();
    const handler = vi.fn(() => true);
    const stop = onKeyDownIn(area, handler);
    area.dispatchEvent(key("ArrowLeft"));
    page.press(key("ArrowLeft"));
    stop();
    area.dispatchEvent(key("ArrowLeft"));
    expect(handler).toHaveBeenCalledOnce();
  });
});

describe("onNearScreen", () => {
  it("waits for the node to come close, then stops watching", () => {
    let report: (entries: { isIntersecting: boolean }[]) => void = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal("window", {
      IntersectionObserver: class {
        disconnect = disconnect;
        observe = vi.fn();
        constructor(callback: typeof report, options: object) {
          report = callback;
          // Without it, images in the chat only start to load once they are visible.
          expect(options).toMatchObject({ scrollMargin: "300px" });
        }
      },
    });
    const handler = vi.fn();
    onNearScreen({}, handler);
    report([{ isIntersecting: false }]);
    expect(handler).not.toHaveBeenCalled();
    report([{ isIntersecting: true }]);
    expect(handler).toHaveBeenCalledOnce();
    expect(disconnect).toHaveBeenCalled();
  });

  it("does not wait where nothing can be observed", () => {
    const handler = vi.fn();
    onNearScreen({}, handler);
    expect(handler).toHaveBeenCalledOnce();
  });
});
