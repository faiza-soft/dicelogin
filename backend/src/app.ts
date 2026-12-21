import express, { type Express } from "express";
import cookieParser from "cookie-parser";
import cors from "cors";

import authRoutes from "./modules/auth/auth.routes.js";
import accountRoutes from "./modules/account/account.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";
import { adminBillingRouter, billingRouter, publicRouter } from "./modules/billing/billing.routes.js";
import { emailsPublicRouter } from "./modules/admin/emails.routes.js";
import { adminTicketsRouter, supportRouter } from "./modules/support/support.routes.js";
import { adminSystemRouter, announcementsRouter, systemPublicRouter } from "./modules/system/system.routes.js";
import { adminBannersRouter, bannersPublicRouter } from "./modules/content/banners.routes.js";
import { maintenanceGate } from "./modules/system/settings.js";
import { templatesRouter } from "./modules/profile/copy.routes.js";
import { blobRouter, syncRouter } from "./modules/sync/sync.routes.js";
import  profileRoutes from "./modules/profile/profile.routes.js";
import { globalLimiter } from "./middlewares/rateLimiter.js";
import { errorHandler } from "./shared/errors/errorHandler.js";
import proxyRoutes from "./modules/proxy/proxy.routes.js";
import savedProxyRoutes from "./modules/proxy/savedProxy.routes.js";
import groupRoutes from "./modules/group/group.routes.js";
import statusRoutes from "./modules/profile/status.routes.js";
import teamRoutes from "./modules/team/team.routes.js";
import auditRoutes from "./modules/audit/audit.routes.js";
import extensionRoutes from "./modules/extension/extension.routes.js";
import morgan from "morgan";
import prisma from "./database/prisma.js";
import helmet from "helmet";
import usageRoutes from "./modules/usage/usage.routes.js";
import { apiKeysRouter, buildV1Router, devicesRouter, webhooksRouter } from "./modules/automation/automation.routes.js";
import { openApiHandler } from "./modules/automation/openapi.js";
import { flowsRouter, runsRouter, schedulesRouter, tasksRouter } from "./modules/automation/workloads.routes.js";
import { adminDownloadsRouter, downloadsRouter } from "./modules/system/downloads.js";
import { ciRouter } from "./modules/system/ci.routes.js";
import { adminContentRouter, contentPublicRouter } from "./modules/content/content.routes.js";
import { adminErrorRouter, clientErrorRouter } from "./modules/clientError/clientError.routes.js";
import transferRoutes from "./modules/transfer/transfer.routes.js";
const app:Express= express();

// Behind a reverse proxy (nginx, Cloudflare): TRUST_PROXY=1 so req.ip is the visitor, not the proxy
if (process.env.TRUST_PROXY) app.set("trust proxy", /^\d+$/.test(process.env.TRUST_PROXY) ? Number(process.env.TRUST_PROXY) : process.env.TRUST_PROXY);

// CLIENT_URL — comma-separated (dev: localhost:8000, desktop app: localhost:17800)
const allowedOrigins = (process.env.CLIENT_URL ?? "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, cb) => cb(null, !origin || allowedOrigins.includes(origin)),
    credentials: true,
    // the website reads a CSV download's file name from it
    exposedHeaders: ["Content-Disposition"],
  }),
);

// Security headers (API শুধু JSON দেয়, তাই default helmet নিয়ম যথেষ্ট) — before every route, the health check too
app.use(helmet());

// Health check for Docker / Coolify / uptime monitors: 200 while the API and the database answer
app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});
// a payment sent by a customer carries its screenshot (up to 3 MB, base64 in JSON)
app.post("/api/billing/invoices/:id/payment", express.json({ limit: "5mb" }));
// a picture for website content (up to 3 MB, base64 in JSON)
app.post("/api/admin/content/media", express.json({ limit: "5mb" }));
// a payment method's QR code picture (up to 3 MB, base64 in JSON)
app.use("/api/admin/billing/payment-methods", express.json({ limit: "5mb" }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(express.urlencoded({extended : true}))
// dev: short coloured lines; production: one standard line per request (with the visitor IP)
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
// 🔥 global security
// installers and update files: before the global limit (the updater downloads in many ranges)
app.use("/api/downloads", downloadsRouter);
// the release workflow uploads the new version (RELEASE_TOKEN)
app.use("/api/ci", ciRouter);
app.use(globalLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/account", accountRoutes);
app.use("/api/public", publicRouter, systemPublicRouter, contentPublicRouter, emailsPublicRouter, bannersPublicRouter);
app.use("/api/announcements", announcementsRouter);
app.use("/api/support", supportRouter);
// signed upload / download links of the local storage driver (no session)
app.use("/api/sync/blob", blobRouter);
app.use("/api/sync", maintenanceGate, syncRouter);
app.use("/api/billing", billingRouter);
app.use("/api/admin/billing", adminBillingRouter);
app.use("/api/admin/tickets", adminTicketsRouter);
app.use("/api/admin/system", adminSystemRouter);
app.use("/api/admin/errors", adminErrorRouter);
app.use("/api/admin/content", adminContentRouter);
app.use("/api/admin/banners", adminBannersRouter);
app.use("/api/admin/downloads", adminDownloadsRouter);
app.use("/api/admin", adminRoutes);
// Maintenance mode stops the customer features below (sign-in, account, support and admin keep working)
app.use(["/api/proxy", "/api/proxies", "/api/groups", "/api/team", "/api/audit", "/api/extensions", "/api/profiles"], maintenanceGate);
app.use("/api/proxy", proxyRoutes);
app.use("/api/proxies", savedProxyRoutes);
app.use("/api/groups", groupRoutes);
app.use("/api/team", teamRoutes);
app.use("/api/audit", auditRoutes);
app.use("/api/extensions", extensionRoutes);
app.use("/api/profiles", profileRoutes);
app.use("/api/statuses", maintenanceGate, statusRoutes);
app.use("/api/transfers", transferRoutes);
app.use("/api/templates", templatesRouter);
app.use("/api/usage", usageRoutes);
app.use("/api/client-errors", clientErrorRouter);
app.use("/api/api-keys", apiKeysRouter);
app.use("/api/webhooks", webhooksRouter);
app.use("/api/devices", maintenanceGate, devicesRouter);
app.use(["/api/flows", "/api/runs", "/api/tasks", "/api/schedules"], maintenanceGate);
app.use("/api/flows", flowsRouter);
app.use("/api/runs", runsRouter);
app.use("/api/tasks", tasksRouter);
app.use("/api/schedules", schedulesRouter);
// Cloud REST API (API keys) — the same routes as the app, limited by the key's permissions
app.use(
  "/api/v1",
  buildV1Router({
    profiles: profileRoutes,
    groups: groupRoutes,
    statuses: statusRoutes,
    proxies: savedProxyRoutes,
    proxyCheck: proxyRoutes,
    templates: templatesRouter,
    usage: usageRoutes,
    openapi: openApiHandler,
    runs: runsRouter,
    flows: flowsRouter,
    schedules: schedulesRouter,
    maintenance: maintenanceGate,
  }),
);

app.use((req, res) => {
  res.status(404).json({ success: false, message: "Not found" });
});

app.use(errorHandler);

export default app;