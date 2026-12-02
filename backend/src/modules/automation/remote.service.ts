import crypto from "crypto";
import type { Response } from "express";
import AppError from "../../shared/errors/AppError.js";
import prisma from "../../database/prisma.js";

// Remote control — a desktop app with "Allow remote control" on keeps one server-sent-events stream open
// (GET /api/devices/stream). The cloud API sends it "launch" / "stop" commands for profiles of the
// workspace the app is working in. The browser's automation port stays on that computer (127.0.0.1).
// In memory: one server process. (With several server processes this needs a shared channel.)

export type RemoteCommand = { id: string; type: "launch" | "stop"; profileId: string; headless?: boolean };

type Conn = {
  userId: string;
  userEmail: string;
  /** the workspace the app is working in */
  ownerId: string;
  deviceId: string;
  deviceName: string;
  connectedAt: Date;
  res: Response;
};

const conns = new Map<string, Conn>(); // key: ownerId:deviceId
const keyOf = (ownerId: string, deviceId: string) => `${ownerId}:${deviceId}`;

const write = (res: Response, event: string, data: unknown) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

export const openStream = (c: Omit<Conn, "connectedAt" | "res">, res: Response) => {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no", // nginx: don't buffer
  });
  const key = keyOf(c.ownerId, c.deviceId);
  // the same computer reconnecting replaces its old stream
  conns.get(key)?.res.end();
  const conn: Conn = { ...c, connectedAt: new Date(), res };
  conns.set(key, conn);
  write(res, "ready", { deviceId: c.deviceId });
  const beat = setInterval(() => res.write(": ping\n\n"), 25_000);
  res.on("close", () => {
    clearInterval(beat);
    if (conns.get(key) === conn) conns.delete(key);
  });
};

export const connectedDevices = (ownerId: string) =>
  [...conns.values()]
    .filter((c) => c.ownerId === ownerId)
    .map((c) => ({ deviceId: c.deviceId, deviceName: c.deviceName, userEmail: c.userEmail, connectedAt: c.connectedAt }));

/**
 * Which computer runs the command: the one asked for; else the one the profile is open on (stop) or was
 * last opened on; else the only connected one.
 */
const pickDevice = async (ownerId: string, profileId: string, deviceId?: string) => {
  const here = [...conns.values()].filter((c) => c.ownerId === ownerId);
  if (!here.length) {
    throw new AppError("No DiceLogin app with remote control on is connected to this workspace.", 409, "NO_DEVICE");
  }
  if (deviceId) {
    const c = here.find((x) => x.deviceId === deviceId);
    if (!c) throw new AppError("That computer isn't connected (or remote control is off there).", 404, "DEVICE_NOT_CONNECTED");
    return c;
  }
  const lock = await prisma.profileLock.findUnique({ where: { profileId }, select: { deviceId: true } });
  const lastSession = await prisma.profileSession.findFirst({ where: { profileId }, orderBy: { startedAt: "desc" }, select: { deviceId: true } });
  for (const want of [lock?.deviceId, lastSession?.deviceId]) {
    const c = want && here.find((x) => x.deviceId === want);
    if (c) return c;
  }
  if (here.length === 1) return here[0];
  throw new AppError("Several computers are connected — send \"device_id\" (see GET /api/v1/devices).", 409, "CHOOSE_DEVICE", {
    devices: here.map((c) => ({ deviceId: c.deviceId, deviceName: c.deviceName })),
  });
};

export const sendCommand = async (
  ownerId: string,
  profileId: string,
  type: RemoteCommand["type"],
  opts: { deviceId?: string; headless?: boolean } = {},
) => {
  const profile = await prisma.profile.findFirst({ where: { id: profileId, userId: ownerId, deletedAt: null }, select: { id: true } });
  if (!profile) throw new AppError("Profile not found", 404, "PROFILE_NOT_FOUND");
  const conn = await pickDevice(ownerId, profileId, opts.deviceId);
  const command: RemoteCommand = { id: `cmd_${crypto.randomBytes(8).toString("hex")}`, type, profileId, ...(opts.headless ? { headless: true } : {}) };
  write(conn.res, "command", command);
  return { commandId: command.id, deviceId: conn.deviceId, deviceName: conn.deviceName };
};
