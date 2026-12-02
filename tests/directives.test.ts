import { describe, expect, it } from "vitest";
import { AGENT_INSTRUCTIONS, parseDirectives } from "../server/directives";

describe("parseDirectives", () => {
  it("reads both directives in the order written", () => {
    const reply = [
      "Here is the chart.",
      "Show image in chat: C:\\work\\chart.png",
      "Open image in side panel: /tmp/out/final render.png",
    ].join("\n");
    expect(parseDirectives(reply)).toEqual([
      { action: "chat", path: "C:\\work\\chart.png" },
      { action: "panel", path: "/tmp/out/final render.png" },
    ]);
  });

  it("accepts list markers, any letter case and wrapped paths", () => {
    expect(parseDirectives("- open image in side panel: `D:/a.png`")).toEqual([{ action: "panel", path: "D:/a.png" }]);
    expect(parseDirectives('> SHOW IMAGE IN CHAT: "D:/b c.png"')).toEqual([{ action: "chat", path: "D:/b c.png" }]);
  });

  it("ignores the phrase inside a sentence", () => {
    expect(parseDirectives("I could write Show image in chat: a.png but will not.")).toEqual([]);
  });

  it("ignores a directive without a path", () => {
    expect(parseDirectives("Open image in side panel:   ")).toEqual([]);
  });
});

describe("AGENT_INSTRUCTIONS", () => {
  it("teaches exactly the phrases the parser understands", () => {
    const quoted = Array.from(AGENT_INSTRUCTIONS.matchAll(/"([^"]+: <path>)"/g), (match) => match[1]);
    expect(quoted).toHaveLength(2);
    expect(quoted.flatMap((line) => parseDirectives(line)).map((directive) => directive.action)).toEqual([
      "chat",
      "panel",
    ]);
  });
});
