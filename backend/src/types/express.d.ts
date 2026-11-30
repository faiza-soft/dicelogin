import { Request } from "express";
import type { Workspace } from "../middlewares/workspace.js";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: string;
      };
      /** withWorkspace — কোন team-এ, কোন role-এ */
      ws?: Workspace;
      /** এই login-এর Device id (token থেকে) */
      sessionDeviceId?: string;
    }
  }
}
