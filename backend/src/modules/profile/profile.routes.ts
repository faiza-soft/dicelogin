import { Router, type Router as ExpressRouter } from "express";
import { isAuth } from "../../middlewares/isAuth.js";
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
  openProfileController,
  closeProfileController,
} from "./profile.controller.js";

const router: ExpressRouter = Router();

router.use(isAuth); // সব route protected

router.post("/", createProfileController); // POST   /api/profiles
router.get("/", getProfilesController); // GET    /api/profiles
router.post("/bulk-delete", bulkDeleteProfilesController); // POST   /api/profiles/bulk-delete { ids }
router.post("/bulk-update", bulkUpdateProfilesController); // POST   /api/profiles/bulk-update { ids, groupId?, addTags?, removeTags? }
router.get("/tags", listTagsController);
router.post("/cookies/preview", previewCookiesController); // POST   /api/profiles/cookies/preview { text } // GET    /api/profiles/tags
router.get("/trash", getTrashController); // GET    /api/profiles/trash
router.post("/trash/restore", restoreProfilesController); // POST   /api/profiles/trash/restore { ids }
router.post("/trash/purge", purgeProfilesController); // POST   /api/profiles/trash/purge { ids } | { all: true }
router.get("/:id", getProfileController); // GET    /api/profiles/:id
router.patch("/:id", updateProfileController); // PATCH  /api/profiles/:id
router.delete("/:id", deleteProfileController); // DELETE /api/profiles/:id (soft)
router.post("/:id/opened", markOpenedController); // POST   /api/profiles/:id/opened (desktop launch হলে সময় লেখা)
router.post("/:id/open", openProfileController); // POST   /api/profiles/:id/open
router.post("/:id/close", closeProfileController); // POST   /api/profiles/:id/close

export default router;
