export type Fingerprint = {
  id: string;
  webrtc: string;
  timezone: string;
  timezoneCustom: string | null;
  location: string;
  locationPermission: string;
  language: string;
  displayLanguage: string;
  customLanguage: string;
  screenResolution: string;
  predefinedScreenResolution: string;
  fonts: string;

  canvasEnabled: boolean;
  canvasNoiseId: string;
  webglImageEnabled: boolean;
  webglImageNoiseId: string;
  audioContextEnabled: boolean;
  audioContextNoiseId: string;
  mediaDeviceEnabled: boolean;
  mediaDeviceAuto: boolean;
  mediaDeviceMic: number;
  mediaDeviceSpeaker: number;
  mediaDeviceCamera: number;
  clientRectsEnabled: boolean;
  clientRectsNoiseId: string;
  speechVoicesEnabled: boolean;

  webglMetadata: string;
  webglVendor: string;
  webglRenderer: string;
  webglRendererFull: string;
  webgpu: string;
  cpuMode: string;
  cpuCore: string;
  ramMode: string;
  ramSize: string;
  deviceNameMode: string;
  deviceNameValue: string;
  macAddressMode: string;
  macAddressValue: string;
  doNotTrack: string;
  portScanProtection: string;
  hardwareAcceleration: string;
  disableTLS: string;
  mobileView?: boolean;
};

export type Proxy = {
  id: string;
  setting: string;
  type: string;
  host: string | null;
  port: number | null;
  username: string | null;
  password: string | null;
  changeIpUrl: string | null;
  ipChecker: string;
};

export type Platform = {
  id: string;
  platform: string;
  username: string;
  password: string;
  twoFAKey: string;
  order: number;
};

export type ProfileTab = {
  id: string;
  url: string;
  order: number;
};

export type Profile = {
  id: string;
  createdAt: string;
  updatedAt: string;
  name: string;
  remark: string;
  cookie: string | null;
  browserType: string;
  browserVersion: number;
  versionMode: string;
  os: string;
  osVersion: string;
  userAgent: string;
  proxy: Proxy | null;
  platforms: Platform[];
  tabs: ProfileTab[];
  fingerprint: Fingerprint | null;
};