import { Router, type Router as ExpressRouter } from "express";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_EDIT, CAN_MANAGE, requirePermission, requireRole, withWorkspace } from "../../middlewares/workspace.js";
import {
  createProfileController,
  getProfilesController,
  getProfileController,
  updateProfileController,
  deleteProfileController,
  bulkDeleteProfilesController,
  getTrashController,
  restoreProfilesController,
  purgeProfilesController,
  markOpenedController,
  bulkUpdateProfilesController,
  listTagsController,
  previewCookiesController,
  lockProfileController,
  unlockProfileController,
  heartbeatController,
} from "./profile.controller.js";
import { pinHandler, unlockPinHandler } from "./pin.routes.js";
import { favoriteHandler, quickDiscardHandler, quickHandler } from "./quick.routes.js";
import { activityHandler, launchEventHandler } from "../automation/automation.routes.js";
import {
  bulkCreateHandler,
  bulkEditHandler,
  cloneHandler,
  cookiesEventHandler,
  exportHandler,
  restoreRevisionHandler,
  revisionsHandler,
} from "./copy.routes.js";

const router: ExpressRouter = Router();

router.use(isAuth, withWorkspace); // সব route protected; কোন team-এ কাজ হচ্ছে

const edit = requireRole(...CAN_EDIT); // Owner, Admin, Manager
const manage = requireRole(...CAN_MANAGE); // Owner, Admin

router.post("/", edit, createProfileController); // POST   /api/profiles
router.get("/", getProfilesController); // GET    /api/profiles
router.post("/quick", edit, ...quickHandler); // POST   /api/profiles/quick { deviceId, browserType?, os?, savedProxyId?, url? } — a temporary profile
router.post("/quick/discard", ...quickDiscardHandler); // POST   /api/profiles/quick/discard { deviceId, ids | keep }
router.post("/bulk-create", edit, ...bulkCreateHandler); // POST   /api/profiles/bulk-create { templateId | settings, count, namePattern, proxies }
router.post("/bulk-edit", edit, ...bulkEditHandler); // POST   /api/profiles/bulk-edit { ids, remark?, proxy?, fingerprint?, tabs? }
router.post("/export", edit, requirePermission("export"), ...exportHandler); // POST   /api/profiles/export { ids, withCookies } — settings for a .dicelogin file
router.post("/bulk-delete", edit, requirePermission("delete"), bulkDeleteProfilesController); // POST   /api/profiles/bulk-delete { ids }
router.post("/bulk-update", edit, bulkUpdateProfilesController); // POST   /api/profiles/bulk-update { ids, groupId?, statusId?, addTags?, removeTags? }
router.get("/tags", listTagsController);
router.post("/cookies/preview", edit, previewCookiesController); // POST   /api/profiles/cookies/preview { text } // GET    /api/profiles/tags
router.post("/locks/heartbeat", heartbeatController); // POST   /api/profiles/locks/heartbeat { deviceId, deviceName, profileIds }
router.get("/trash", manage, getTrashController); // GET    /api/profiles/trash
router.post("/trash/restore", manage, restoreProfilesController); // POST   /api/profiles/trash/restore { ids }
router.post("/trash/purge", manage, requirePermission("delete"), purgeProfilesController); // POST   /api/profiles/trash/purge { ids } | { all: true }
router.get("/:id", getProfileController); // GET    /api/profiles/:id
router.patch("/:id", edit, updateProfileController);
router.post("/:id/cookies-event", edit, ...cookiesEventHandler); // POST   /api/profiles/:id/cookies-event { action, count, format? }
router.put("/:id/favorite", ...favoriteHandler); // PUT    /api/profiles/:id/favorite { favorite }
router.get("/:id/revisions", ...revisionsHandler); // GET    /api/profiles/:id/revisions — settings history
router.post("/:id/revisions/:rid/restore", edit, ...restoreRevisionHandler);
router.post("/:id/clone", edit, ...cloneHandler); // POST   /api/profiles/:id/clone { count?, withCookies?, namePattern? }
router.delete("/:id", edit, requirePermission("delete"), deleteProfileController); // DELETE /api/profiles/:id (soft)
router.post("/:id/lock", lockProfileController); // POST   /api/profiles/:id/lock { deviceId, deviceName, force? } — 409 অন্য PC-তে খোলা
router.post("/:id/unlock", unlockProfileController); // POST   /api/profiles/:id/unlock { deviceId }
router.post("/:id/opened", markOpenedController);
router.post("/:id/launch-events", ...launchEventHandler); // POST   /api/profiles/:id/launch-events { source, result, error?, durationMs? } — from the desktop app
router.get("/:id/activity", activityHandler); // GET    /api/profiles/:id/activity
router.put("/:id/pin", edit, ...pinHandler); // PUT    /api/profiles/:id/pin { pin: "1234" | null, currentPin? }
router.post("/:id/pin/verify", ...unlockPinHandler); // POST   /api/profiles/:id/pin/verify { pin } → { token } for X-Profile-Unlock // POST   /api/profiles/:id/opened (desktop launch হলে সময় লেখা)

export default router;
