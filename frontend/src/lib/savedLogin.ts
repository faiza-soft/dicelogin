// Login page-এর "Remember me"।
// Desktop app (Electron): email + password OS-encrypted (DPAPI) ফাইলে — main process-এ।
// সাধারণ browser: শুধু email, localStorage-এ (password কখনো browser storage-এ নয়)।

const EMAIL_KEY = "dicelogin-remembered-email";

const desktopApi = () => (typeof window !== "undefined" ? window.dicelogin?.savedLogin : undefined);

/** Password-ও রাখা যাবে কিনা (শুধু desktop app-এ, OS encryption থাকলে) */
export const canSavePassword = async () => {
  try {
    return (await desktopApi()?.available()) ?? false;
  } catch {
    return false;
  }
};

export const loadSavedLogin = async (): Promise<{ email: string; password: string } | null> => {
  try {
    const saved = await desktopApi()?.get();
    if (saved) return saved;
  } catch {
    /* fall through */
  }
  try {
    const email = localStorage.getItem(EMAIL_KEY);
    return email ? { email, password: "" } : null;
  } catch {
    return null;
  }
};

export const saveLogin = async (email: string, password: string) => {
  const api = desktopApi();
  let savedPassword = false;
  try {
    if (api && (await api.available())) savedPassword = await api.save(email, password);
  } catch {
    savedPassword = false;
  }
  try {
    localStorage.setItem(EMAIL_KEY, email);
  } catch {
    /* storage blocked */
  }
  return savedPassword;
};

export const clearSavedLogin = async () => {
  try {
    await desktopApi()?.clear();
  } catch {
    /* ignore */
  }
  try {
    localStorage.removeItem(EMAIL_KEY);
  } catch {
    /* ignore */
  }
};
