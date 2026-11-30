import api, { clearTokens, getStoredRefreshToken, isDesktopAuth, storeTokens } from "@/lib/api";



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
  const { data } = await api.post("/auth/verify-signup", payload);
  await storeTokens(data); // desktop: token রাখা (browser-এ cookie)
  return data;
};

export const login = async (email: string, password: string) => {
  const { data } = await api.post("/auth/login", { email, password });
  await storeTokens(data); // desktop: token রাখা (browser-এ cookie)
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
