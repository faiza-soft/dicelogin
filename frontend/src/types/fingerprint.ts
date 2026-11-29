export type FingerprintPayload = {
  webrtc: string;
  timezone: string;
  location: string;
  locationPermission: string;
  language: string;
  displayLanguage: string;
  customLanguage: string;
  screenResolution: string;
  predefinedScreenResolution: string;
  fonts: string;

  canvas:       { enabled: boolean; noiseId: string | null };
  webglImage:   { enabled: boolean; noiseId: string | null };
  audioContext: { enabled: boolean; noiseId: string | null };
  mediaDevice:  {
    enabled: boolean;
    auto: boolean;
    microphone: number;
    speaker: number;
    camera: number;
  };
  clientRects:  { enabled: boolean; noiseId: string | null };
  speechVoices: { enabled: boolean };

  webglMetadata: {
    mode: string;
    vendor: string | null;
    rendererShort: string | null;
    rendererFull: string | null;
  };

  webgpu: string;
  cpu:    { mode: string; cores: string | null };
  ram:    { mode: string; size: string | null };

  deviceName:  { mode: string; value: string | null };
  macAddress:  { mode: string; value: string | null };

  doNotTrack:           string;
  portScanProtection:   string;
  hardwareAcceleration: string;
  disableTLS:           string;
};