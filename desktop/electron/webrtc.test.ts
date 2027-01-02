import { expect, it } from "vitest";
import { webrtcArgs } from "./webrtc";

it("gives the WebRTC policy under Chrome's present name, and the one older versions know", () => {
  expect(webrtcArgs("protect")).toEqual(["--webrtc-ip-handling-policy=disable_non_proxied_udp", "--force-webrtc-ip-handling-policy=disable_non_proxied_udp"]);
  expect(webrtcArgs("public_only")[0]).toBe("--webrtc-ip-handling-policy=default_public_interface_only");
  expect(webrtcArgs("default")).toEqual([]);
  expect(webrtcArgs(undefined)).toEqual([]);
});
