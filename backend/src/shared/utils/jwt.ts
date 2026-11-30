import jwt from "jsonwebtoken";

export type TokenPayload = {
  id: string;
  role?: string;
  deviceId?: string;
};

export const signAccessToken = (payload: TokenPayload) =>
  jwt.sign(payload, process.env.JWT_SECRET!, { expiresIn: "15m" });

export const signRefreshToken = (payload: TokenPayload) =>
  jwt.sign(payload, process.env.REFRESH_SECRET!, { expiresIn: "30d" });

export const verifyRefreshToken = (token: string) =>
  jwt.verify(token, process.env.REFRESH_SECRET!) as TokenPayload;

export const verifyAccessToken = (token: string) =>
  jwt.verify(token, process.env.JWT_SECRET!) as TokenPayload;

// Two-step sign-in: after the password is right, a 5-minute ticket that is only good for
// /auth/login/2fa. Signed with a different key, so it can never be used as an access token.
export type TwoFactorTicket = { id: string; purpose: "2fa"; dn: string; cl: "desktop" | "web" };

const ticketSecret = () => `${process.env.JWT_SECRET!}:two-factor-ticket`;

export const signTwoFactorTicket = (payload: Omit<TwoFactorTicket, "purpose">) =>
  jwt.sign({ ...payload, purpose: "2fa" }, ticketSecret(), { expiresIn: "5m" });

export const verifyTwoFactorTicket = (token: string) => {
  const t = jwt.verify(token, ticketSecret()) as TwoFactorTicket;
  if (t.purpose !== "2fa") throw new Error("Wrong ticket");
  return t;
};
