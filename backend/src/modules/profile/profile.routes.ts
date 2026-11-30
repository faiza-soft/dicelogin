import { Router, type Router as ExpressRouter } from "express";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_EDIT, CAN_MANAGE, requireRole, withWorkspace } from "../../middlewares/workspace.js";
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
  openProfileController,
  closeProfileController,
} from "./profile.controller.js";

const router: ExpressRouter = Router();

router.use(isAuth, withWorkspace); // সব route protected; কোন team-এ কাজ হচ্ছে

const edit = requireRole(...CAN_EDIT); // Owner, Admin, Manager
const manage = requireRole(...CAN_MANAGE); // Owner, Admin

router.post("/", edit, createProfileController); // POST   /api/profiles
router.get("/", getProfilesController); // GET    /api/profiles
router.post("/bulk-delete", edit, bulkDeleteProfilesController); // POST   /api/profiles/bulk-delete { ids }
router.post("/bulk-update", edit, bulkUpdateProfilesController); // POST   /api/profiles/bulk-update { ids, groupId?, addTags?, removeTags? }
router.get("/tags", listTagsController);
router.post("/cookies/preview", edit, previewCookiesController); // POST   /api/profiles/cookies/preview { text } // GET    /api/profiles/tags
router.post("/locks/heartbeat", heartbeatController); // POST   /api/profiles/locks/heartbeat { deviceId, deviceName, profileIds }
router.get("/trash", manage, getTrashController); // GET    /api/profiles/trash
router.post("/trash/restore", manage, restoreProfilesController); // POST   /api/profiles/trash/restore { ids }
router.post("/trash/purge", manage, purgeProfilesController); // POST   /api/profiles/trash/purge { ids } | { all: true }
router.get("/:id", getProfileController); // GET    /api/profiles/:id
router.patch("/:id", edit, updateProfileController); // PATCH  /api/profiles/:id
router.delete("/:id", edit, deleteProfileController); // DELETE /api/profiles/:id (soft)
router.post("/:id/lock", lockProfileController); // POST   /api/profiles/:id/lock { deviceId, deviceName, force? } — 409 অন্য PC-তে খোলা
router.post("/:id/unlock", unlockProfileController); // POST   /api/profiles/:id/unlock { deviceId }
router.post("/:id/opened", markOpenedController); // POST   /api/profiles/:id/opened (desktop launch হলে সময় লেখা)
router.post("/:id/open", openProfileController); // POST   /api/profiles/:id/open
router.post("/:id/close", closeProfileController); // POST   /api/profiles/:id/close

export default router;
