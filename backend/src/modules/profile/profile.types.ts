export type CreateProfileDto = {
  name?: string;
  remark?: string;
  /** Cookie export (JSON / Netscape) — null বা "" = মুছে ফেলা, না পাঠালে আগেরটাই থাকে */
  cookie?: string | null;
  groupId?: string | null;
  tags?: string[];
  /** none | cookies | cache | all */
  clearOnClose?: string;
  /** keep browser data in the cloud (default on) */
  cloudSync?: boolean;
  /** saved proxy ids tried in order if the main proxy doesn’t answer */
  backupProxyIds?: string[];
  /** bookmarks, startup, home page, colour, downloads, privacy toggles — absent: unchanged, null: defaults */
  browserPrefs?: Record<string, unknown> | null;
  /** extra protection (experimental) — absent: unchanged, null: off */
  protection?: Record<string, unknown> | null;

  /** left out: Windows 11, DiceCore (newest versions) and a matching user agent */
  os?: { type: string; version?: string | number };
  browser?: { type: string; version?: number; versionMode?: string };
  userAgent?: string;

  proxy?: {
    setting: string;
    type: string;
    host?: string;
    port?: number;
    username?: string;
    password?: string;
    changeIpUrl?: string;
    ipChecker?: string;
    savedProxyId?: string | null; // setting === "saved" হলে
  } | null;

  platforms?: {
    platformKey: string;
    username?: string;
    password?: string;
    tfaKey?: string;
    sortOrder?: number;
  }[];

  tabs?: (string | { url: string; sortOrder?: number })[];

  fingerprint?: {
    webrtc?: string;
    timezone?: string;
    timezoneCustom?: string;
    location?: string;
    locationPermission?: string;
    language?: string;
    displayLanguage?: string;
    customLanguage?: string;
    screenResolution?: string;
    customResolutionValue?: string;
    cpuMode?: string;
    cpuCore?: string;
    mediaDeviceEnabled?: boolean;
    predefinedScreenResolution?: string;
    fonts?: string;
    mobileView?: boolean;
    canvas?: { enabled: boolean; noiseId: string | null };
    webglImage?: { enabled: boolean; noiseId: string | null };
    audioContext?: { enabled: boolean; noiseId: string | null };
    mediaDevice?: { enabled: boolean; auto: boolean; microphone: number; speaker: number; camera: number };
    clientRects?: { enabled: boolean; noiseId: string | null };
    speechVoices?: { enabled: boolean };
    webglMetadata?: { mode: string; vendor: string | null; rendererShort: string | null; rendererFull: string | null };
    webgpu?: string;
    cpu?: { mode: string; cores: string | null };
    ram?: { mode: string; size: string | null };
    deviceName?: { mode: string; value: string | null };
    macAddress?: { mode: string; value: string | null };
    doNotTrack?: string;
    portScanProtection?: string;
    hardwareAcceleration?: string;
    disableTLS?: string;
  } | null;
};



