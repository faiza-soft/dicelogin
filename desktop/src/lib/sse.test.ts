import { describe, expect, it } from "vitest";
import { parseSse } from "./sse";

describe("parseSse", () => {
  it("reads whole events, skips comments, keeps a half-received event for later", () => {
    const got: [string, string][] = [];
    const rest = parseSse(
      'event: ready\ndata: {"deviceId":"x"}\n\n: ping\n\nevent: command\ndata: {"type":"launch"}\n\nevent: command\ndata: {"ty',
      (e, d) => got.push([e, d]),
    );
    expect(got).toEqual([
      ["ready", '{"deviceId":"x"}'],
      ["command", '{"type":"launch"}'],
    ]);
    expect(rest).toBe('event: command\ndata: {"ty');
    parseSse(rest + 'pe":"stop"}\n\n', (e, d) => got.push([e, d]));
    expect(got.at(-1)).toEqual(["command", '{"type":"stop"}']);
  });
});
