import { Router, type Router as ExpressRouter } from "express";
import { checkProxy } from "./proxy.controller.js";
import { isAuth } from "../../middlewares/isAuth.js";

const router:ExpressRouter = Router();

router.use(isAuth);

router.post("/check-proxy", checkProxy);

export default router;