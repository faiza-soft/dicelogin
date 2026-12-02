import { Request } from "express";
import type { Workspace } from "../middlewares/workspace.js";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: string;
        /** two-step sign-in on (staff must have it) */
        twoFactor?: boolean;
      };
      /** withWorkspace — কোন team-এ, কোন role-এ */
      ws?: Workspace;
      /** এই login-এর Device id (token থেকে) */
      sessionDeviceId?: string;
      /** cloud REST API (/api/v1): the key used — the request acts as the workspace owner within these scopes */
      apiKey?: { id: string; name: string; scopes: string[] };
    }
  }
}
