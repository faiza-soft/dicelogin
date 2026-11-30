import api, { clearTokens, getStoredRefreshToken, isDesktopAuth, storeTokens } from "@/lib/api";

/** Desktop app: এই PC-র নাম (Settings → Signed-in devices-এ দেখায়); browser-এ server নিজে বোঝে */
const deviceName = async () => {
  try {
    return (await window.dicelogin?.app?.device?.())?.name;
  } catch {
    return undefined;
  }
};



// OTP send
export const sendOtp = async (email: string) => {
  const { data } = await api.post("/auth/send-otp", { email });
  return data;
};

// Signup verify
export const verifySignup = async (payload: {
  email: string;
  otp: string;
  password: string;
  referral?: string;
}) => {
  const { data } = await api.post("/auth/verify-signup", { ...payload, deviceName: await deviceName() });
  await storeTokens(data); // desktop: token রাখা (browser-এ cookie)
  return data;
};

/** twoFactorRequired হলে ticket সহ ফেরত — তখন loginTwoFactor() দিয়ে code পাঠাতে হবে */
export const login = async (
  email: string,
  password: string,
): Promise<{ twoFactorRequired?: boolean; ticket?: string }> => {
  const { data } = await api.post("/auth/login", { email, password, deviceName: await deviceName() });
  if (data?.twoFactorRequired) return { twoFactorRequired: true, ticket: data.ticket };
  await storeTokens(data); // desktop: token রাখা (browser-এ cookie)
  return data;
};

/** Two-step sign-in: authenticator app-এর code বা backup code */
export const loginTwoFactor = async (ticket: string, code: string): Promise<{ backupCodesLeft?: number }> => {
  const { data } = await api.post("/auth/login/2fa", { ticket, code });
  await storeTokens(data);
  return data;
};

export const getMe = async () => {
  const { data } = await api.get("/auth/me");
  return data.user;
};

export const logout = async () => {
  try {
    const body = isDesktopAuth() ? { refreshToken: await getStoredRefreshToken() } : undefined;
    const { data } = await api.post("/auth/logout", body);
    return data;
  } finally {
    await clearTokens();
    try {
      localStorage.removeItem("dicelogin.workspace");
    } catch {
      /* storage নেই */
    }
  }
};

// Forgot / reset password
export const forgotPassword = async (email: string) => {
  const { data } = await api.post("/auth/password/forgot", { email });
  return data;
};

export const resetPassword = async (payload: { email: string; otp: string; password: string }) => {
  const { data } = await api.post("/auth/password/reset", payload);
  return data;
};

// ─── Signed-in devices ───────────────────────────────────────

export type SignedInDevice = {
  id: string;
  name: string;
  client: "desktop" | "web";
  lastSeenAt: string;
  lastIp: string | null;
  createdAt: string;
  current: boolean;
};

export const listDevices = async (): Promise<SignedInDevice[]> => (await api.get("/auth/devices")).data.devices ?? [];

export const signOutDevice = async (id: string) => (await api.post(`/auth/devices/${id}/sign-out`)).data;

export const signOutOtherDevices = async (): Promise<{ signedOut: number }> =>
  (await api.post("/auth/devices/sign-out-others")).data;
