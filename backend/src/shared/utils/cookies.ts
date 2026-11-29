import { Response } from "express";
export const setCookies = (res: Response, access: string, refresh: string) => {
  res.cookie("accessToken", access, {
    httpOnly: true,
    sameSite: "lax",
     secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 15 * 60 * 1000,
  });

  res.cookie("refreshToken", refresh, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
};
export const clearCookies = (res:Response) => {
  res.clearCookie("accessToken", { path: "/" });
  res.clearCookie("refreshToken", { path: "/" });
};