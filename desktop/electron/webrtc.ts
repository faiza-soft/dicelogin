// WebRTC can reach a server around the proxy (over UDP) and show it this computer's real address.
const POLICY: Record<string, string> = {
  protect: "disable_non_proxied_udp",
  public_only: "default_public_interface_only",
};

/** Chrome's switch for the profile's WebRTC setting. Chrome renamed it (158 and newer only know the name without
 * "force-") and ignores a switch it doesn't know without a word, so both names are given */
export const webrtcArgs = (setting: string | undefined) => {
  const policy = setting ? POLICY[setting] : undefined;
  return policy ? [`--webrtc-ip-handling-policy=${policy}`, `--force-webrtc-ip-handling-policy=${policy}`] : [];
};
