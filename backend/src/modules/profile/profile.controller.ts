import { Request, Response, NextFunction } from "express";
import AppError from "../../shared/errors/AppError.js";
import { CreateProfileDto } from "./profile.types.js";
import { emitEvent } from "../automation/webhook.service.js";
import { cookieSummary, parseCookies } from "./cookies.js";
import { acquireLock, heartbeat, readDevice, releaseLock } from "./lock.service.js";
import { assertGroupAllowed, assertProfilesVisible, canSeeGroup } from "../../middlewares/workspace.js";
import { audit, auditProfiles, profileName } from "../audit/audit.service.js";
import { extensionsForProfile } from "../extension/extension.service.js";
import { recordRevision } from "./history.service.js";
import { backupConnections } from "../proxy/savedProxy.service.js";
import { assertUnlocked } from "./pin.service.js";
import { mergeProfileDto } from "./copy.service.js";
import {
  createProfile,
  getProfiles,
  getProfile,
  updateProfile,
  deleteProfiles,
  getTrash,
  restoreProfiles,
  purgeProfiles,
  markProfileOpened,
  bulkUpdateProfiles,
  listTags,
} from "./profile.service.js";

export const createProfileController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.ws!.ownerId;
    const dto: CreateProfileDto = req.body;
    assertGroupAllowed(req.ws!, dto?.groupId);
    const profile = await createProfile(userId, dto, { createdBy: req.ws! });
    audit(req, "profile.create", { type: "profile", id: profile.id, name: profile.name || "Untitled profile" });
    emitEvent(req.ws!.ownerId, "profile.created", { profileId: profile.id, profileName: profile.name, by: req.user!.email });
    res.status(201).json({ success: true, profile });
  } catch (err) {
    next(err);
  }
};

export const getProfilesController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.ws!.ownerId;
    const ws = req.ws!;
    const profiles = (await getProfiles(userId, req.user!.id)).filter((p) => canSeeGroup(ws, p.groupId));
    res.json({ success: true, profiles });
  } catch (err) {
    next(err);
  }
};

export const getProfileController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await assertProfilesVisible(req.ws!, [String(req.params.id)]);
    await assertUnlocked(req, req.ws!.ownerId, [String(req.params.id)]);
    const profile = await getProfile(req.ws!.ownerId, String(req.params.id));
    // খোলার সময় যে extension-গুলো বসবে (চালু, এই browser-এর, এই group-এর বা সব group-এর)
    const extensions = profile
      ? await extensionsForProfile(req.ws!.ownerId, profile.browserType === "firefox" ? "firefox" : "chromium", profile.groupId)
      : [];
    // backup proxies (failover) with their passwords — only for opening the profile
    const backupProxies = profile ? await backupConnections(req.ws!.ownerId, profile.backupProxyIds ?? []) : [];
    res.json({ success: true, profile: profile && { ...profile, extensions, backupProxies } });
  } catch (err) {
    next(err);
  }
};

export const updateProfileController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await assertProfilesVisible(req.ws!, [String(req.params.id)]);
    assertGroupAllowed(req.ws!, (req.body as CreateProfileDto)?.groupId);
    const current = await getProfile(req.ws!.ownerId, String(req.params.id));
    if (!current) throw new AppError("Profile not found", 404, "PROFILE_NOT_FOUND");
    // fields left out stay as they are (the app sends every field; API callers send only what changes)
    const dto = mergeProfileDto(current, (req.body ?? {}) as CreateProfileDto);
    await recordRevision(req.ws!.ownerId, String(req.params.id), req.user!.email);
    const profile = await updateProfile(req.ws!.ownerId, String(req.params.id), dto);
    audit(
      req,
      "profile.update",
      { type: "profile", id: String(req.params.id), name: profile?.name || "Untitled profile" },
      dto?.cookie !== undefined ? { cookies: dto.cookie ? "imported" : "removed" } : undefined,
    );
    res.json({ success: true, profile });
  } catch (err) {
    next(err);
  }
};

export const deleteProfileController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await assertProfilesVisible(req.ws!, [String(req.params.id)]);
    const name = await profileName(req.ws!.ownerId, String(req.params.id));
    const result = await deleteProfiles(req.ws!.ownerId, [String(req.params.id)]);
    audit(req, "profile.delete", { type: "profile", id: String(req.params.id), name });
    emitEvent(req.ws!.ownerId, "profile.deleted", { profileIds: [String(req.params.id)], by: req.user!.email });
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

/** POST /profiles/bulk-delete { ids: string[] } */
export const bulkDeleteProfilesController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    await assertProfilesVisible(req.ws!, ids);
    await auditProfiles(req, "profile.delete", ids);
    const deleted = await deleteProfiles(req.ws!.ownerId, ids);
    emitEvent(req.ws!.ownerId, "profile.deleted", { profileIds: ids, by: req.user!.email });
    res.json({ success: true, ...deleted });
  } catch (err) {
    next(err);
  }
};


const idsFromBody = (req: Request): string[] => (Array.isArray(req.body?.ids) ? req.body.ids : []);

export const getTrashController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, profiles: await getTrash(req.ws!.ownerId) });
  } catch (err) {
    next(err);
  }
};

/** POST /profiles/trash/restore { ids } */
export const restoreProfilesController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await restoreProfiles(req.ws!.ownerId, idsFromBody(req));
    await auditProfiles(req, "profile.restore", idsFromBody(req));
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

/** POST /profiles/trash/purge { ids } — ids না দিলে পুরো trash খালি */
export const purgeProfilesController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const ids = req.body?.all === true ? undefined : idsFromBody(req);
    if (ids) await auditProfiles(req, "profile.purge", ids);
    const result = await purgeProfiles(req.ws!.ownerId, ids);
    if (!ids) audit(req, "profile.purge", { type: "profile", name: "Emptied the trash" }, { count: result.purged });
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

export const markOpenedController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await assertProfilesVisible(req.ws!, [String(req.params.id)]);
    const result = await markProfileOpened(req.ws!.ownerId, String(req.params.id));
    const device = typeof req.body?.deviceName === "string" ? req.body.deviceName.slice(0, 80) : undefined;
    audit(
      req,
      "profile.open",
      { type: "profile", id: String(req.params.id), name: await profileName(req.ws!.ownerId, String(req.params.id)) },
      device ? { device } : undefined,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const bulkUpdateProfilesController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { ids, groupId, statusId, addTags, removeTags } = req.body ?? {};
    await assertProfilesVisible(req.ws!, Array.isArray(ids) ? ids : []);
    if (groupId !== undefined) assertGroupAllowed(req.ws!, groupId);
    const change = {
      groupId: groupId === undefined ? undefined : typeof groupId === "string" ? groupId : null,
      statusId: statusId === undefined ? undefined : typeof statusId === "string" && statusId ? statusId : null,
      addTags: Array.isArray(addTags) ? addTags : [],
      removeTags: Array.isArray(removeTags) ? removeTags : [],
    };
    const result = await bulkUpdateProfiles(req.ws!.ownerId, Array.isArray(ids) ? ids : [], change);
    await auditProfiles(req, "profile.organize", Array.isArray(ids) ? ids : [], {
      ...(change.groupId !== undefined ? { group: change.groupId ? "changed" : "removed" } : {}),
      ...(change.statusId !== undefined ? { status: change.statusId ? "changed" : "removed" } : {}),
      ...(change.addTags.length ? { addTags: change.addTags.slice(0, 20) } : {}),
      ...(change.removeTags.length ? { removeTags: change.removeTags.slice(0, 20) } : {}),
    });
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

export const listTagsController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, tags: await listTags(req.ws!.ownerId, req.ws!.groupIds) });
  } catch (err) {
    next(err);
  }
};

/** Cookie paste / file — save করার আগে কতগুলো পড়া গেল দেখানো (কিছু save হয় না) */
export const previewCookiesController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const text = typeof req.body?.text === "string" ? req.body.text : "";
    if (text.length > 900_000) {
      res.status(400).json({ success: false, message: "The cookie list is too large." });
      return;
    }
    const { cookies, errors, format } = parseCookies(text);
    res.json({ success: true, format, errors, cookies, ...cookieSummary(cookies) });
  } catch (err) {
    next(err);
  }
};

// ─── Running state (lock + heartbeat) ────────────────────────

export const lockProfileController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const device = readDevice(req.body);
    await assertProfilesVisible(req.ws!, [String(req.params.id)]);
    const { tookOverFrom, ...lock } = await acquireLock(
      req.ws!.ownerId,
      String(req.params.id),
      device,
      req.body?.force === true,
      req.user!.email,
    );
    if (tookOverFrom) {
      audit(
        req,
        "profile.takeover",
        { type: "profile", id: String(req.params.id), name: await profileName(req.ws!.ownerId, String(req.params.id)) },
        { device: device.deviceName, from: tookOverFrom.deviceName, fromUser: tookOverFrom.userEmail || undefined },
      );
    }
    res.json({ success: true, lock });
  } catch (err) {
    next(err);
  }
};

export const unlockProfileController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, ...(await releaseLock(String(req.params.id), readDevice(req.body))) });
  } catch (err) {
    next(err);
  }
};

export const heartbeatController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const ids = Array.isArray(req.body?.profileIds) ? req.body.profileIds : [];
    res.json({ success: true, ...(await heartbeat(readDevice(req.body), ids)) });
  } catch (err) {
    next(err);
  }
};
