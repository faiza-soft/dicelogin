import { Request, Response, NextFunction } from "express";
import { CreateProfileDto } from "./profile.types.js";
import { cookieSummary, parseCookies } from "./cookies.js";
import { acquireLock, heartbeat, readDevice, releaseLock } from "./lock.service.js";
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
  openBrowserProfile,
  closeBrowserProfile,
} from "./profile.service.js";

export const createProfileController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const dto: CreateProfileDto = req.body;
    const profile = await createProfile(userId, dto);
    res.status(201).json({ success: true, profile });
  } catch (err) {
    next(err);
  }
};

export const getProfilesController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const profiles = await getProfiles(userId);
    res.json({ success: true, profiles });
  } catch (err) {
    next(err);
  }
};

export const openProfileController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    
    if (typeof id !== 'string' || typeof userId !== 'string') {
       res.status(400).json({ success: false, message: "Invalid ID format" });
       return; 
    }
    const result = await openBrowserProfile(userId, id);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const closeProfileController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id as string;
    const profileId = req.params.id as string;
    const result = await closeBrowserProfile(userId, profileId);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const getProfileController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const profile = await getProfile(req.user!.id, String(req.params.id));
    res.json({ success: true, profile });
  } catch (err) {
    next(err);
  }
};

export const updateProfileController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const profile = await updateProfile(req.user!.id, String(req.params.id), req.body as CreateProfileDto);
    res.json({ success: true, profile });
  } catch (err) {
    next(err);
  }
};

export const deleteProfileController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, ...(await deleteProfiles(req.user!.id, [String(req.params.id)])) });
  } catch (err) {
    next(err);
  }
};

/** POST /profiles/bulk-delete { ids: string[] } */
export const bulkDeleteProfilesController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    res.json({ success: true, ...(await deleteProfiles(req.user!.id, ids)) });
  } catch (err) {
    next(err);
  }
};


const idsFromBody = (req: Request): string[] => (Array.isArray(req.body?.ids) ? req.body.ids : []);

export const getTrashController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, profiles: await getTrash(req.user!.id) });
  } catch (err) {
    next(err);
  }
};

/** POST /profiles/trash/restore { ids } */
export const restoreProfilesController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, ...(await restoreProfiles(req.user!.id, idsFromBody(req))) });
  } catch (err) {
    next(err);
  }
};

/** POST /profiles/trash/purge { ids } — ids না দিলে পুরো trash খালি */
export const purgeProfilesController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const ids = req.body?.all === true ? undefined : idsFromBody(req);
    res.json({ success: true, ...(await purgeProfiles(req.user!.id, ids)) });
  } catch (err) {
    next(err);
  }
};

export const markOpenedController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await markProfileOpened(req.user!.id, String(req.params.id)));
  } catch (err) {
    next(err);
  }
};

export const bulkUpdateProfilesController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { ids, groupId, addTags, removeTags } = req.body ?? {};
    res.json({
      success: true,
      ...(await bulkUpdateProfiles(req.user!.id, Array.isArray(ids) ? ids : [], {
        groupId: groupId === undefined ? undefined : typeof groupId === "string" ? groupId : null,
        addTags: Array.isArray(addTags) ? addTags : [],
        removeTags: Array.isArray(removeTags) ? removeTags : [],
      })),
    });
  } catch (err) {
    next(err);
  }
};

export const listTagsController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, tags: await listTags(req.user!.id) });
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
    const lock = await acquireLock(req.user!.id, String(req.params.id), device, req.body?.force === true);
    res.json({ success: true, lock });
  } catch (err) {
    next(err);
  }
};

export const unlockProfileController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, ...(await releaseLock(req.user!.id, String(req.params.id), readDevice(req.body))) });
  } catch (err) {
    next(err);
  }
};

export const heartbeatController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const ids = Array.isArray(req.body?.profileIds) ? req.body.profileIds : [];
    res.json({ success: true, ...(await heartbeat(req.user!.id, readDevice(req.body), ids)) });
  } catch (err) {
    next(err);
  }
};
