import type { RequestHandler } from "express";
import { SCOPES } from "./apiKey.service.js";
import { EVENTS } from "./webhook.service.js";

// OpenAPI 3.1 description of the cloud REST API (/api/v1). Kept by hand next to the routes;
// the request bodies are the same ones the app sends.

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const ok = (schema: object, description = "OK") => ({ description, content: { "application/json": { schema } } });
const idParam = { name: "id", in: "path", required: true, schema: { type: "string" } };
const errors = {
  "401": { description: "Missing, wrong, expired or revoked API key", content: { "application/json": { schema: ref("Error") } } },
  "403": { description: "The key lacks the permission, or the plan has no API", content: { "application/json": { schema: ref("Error") } } },
  "429": { description: "Too many requests for this key this minute (see Retry-After)", content: { "application/json": { schema: ref("Error") } } },
};

const op = (summary: string, scope: string, extra: Record<string, unknown> = {}) => ({
  summary,
  description: `Permission: \`${scope}\``,
  responses: { "200": ok({ type: "object" }), ...errors },
  ...extra,
});

const body = (schema: object) => ({ requestBody: { required: true, content: { "application/json": { schema } } } });

const idList = (name: string) => ({ type: "object", required: [name], properties: { [name]: { type: "array", items: { type: "string" } } } });

export const openApiSpec = (serverUrl: string) => ({
  openapi: "3.1.0",
  info: {
    title: "DiceLogin API",
    version: "1.0.0",
    description:
      "Manage profiles, groups, proxies and webhooks, and open profiles on your computers. " +
      "Create a key in Account → API and webhooks; send it as `Authorization: Bearer dl_live_…`. " +
      "A key acts as the workspace owner, limited to its permissions. Responses are `{ success: true, … }` or " +
      "`{ success: false, message, error: { code } }`.",
  },
  servers: [{ url: serverUrl }],
  security: [{ apiKey: [] }],
  components: {
    securitySchemes: { apiKey: { type: "http", scheme: "bearer", description: `Permissions: ${SCOPES.join(", ")}` } },
    schemas: {
      Error: {
        type: "object",
        properties: { success: { const: false }, message: { type: "string" }, error: { type: "object", properties: { code: { type: "string" } } } },
      },
      ProfileInput: {
        type: "object",
        description:
          "Every field is optional. Left out: Windows 11, DiceCore (a version the app ships) and a matching user agent — " +
          "so `{ \"name\": \"Shop 1\" }` is enough.",
        properties: {
          name: { type: "string" },
          remark: { type: "string" },
          groupId: { type: ["string", "null"] },
          tags: { type: "array", items: { type: "string" } },
          os: { type: "object", properties: { type: { enum: ["windows", "mac", "linux", "android", "ios"] }, version: { type: "string" } } },
          browser: {
            type: "object",
            properties: {
              type: { enum: ["chromium", "firefox"], description: "chromium = DiceCore, firefox = DiceFox" },
              version: { type: "integer", description: "A recent major version (the 10 newest of each browser are offered); left out: one of the 3 newest" },
              versionMode: { enum: ["auto", "manual"] },
            },
          },
          userAgent: { type: "string", description: "Left out: built to match the OS and browser" },
          proxy: {
            type: ["object", "null"],
            properties: {
              setting: { enum: ["custom", "saved"] },
              type: { enum: ["http", "https", "socks5", "socks4", "ssh"] },
              host: { type: "string" },
              port: { type: "integer" },
              username: { type: ["string", "null"] },
              password: { type: ["string", "null"] },
              savedProxyId: { type: "string" },
            },
          },
          backupProxyIds: { type: "array", items: { type: "string" } },
          cookie: { type: ["string", "null"], description: "Cookies as JSON (EditThisCookie / Cookie-Editor), base64 of that JSON, or Netscape text" },
          tabs: { type: "array", items: { type: "object", properties: { url: { type: "string" } } } },
          fingerprint: { type: "object", description: "webrtc, language, timezone, location, screen, CPU, Do Not Track, mobileView (Android / iOS: false opens an ordinary window) …" },
          clearOnClose: { enum: ["none", "cookies", "cache", "all"] },
          cloudSync: { type: "boolean" },
        },
      },
      SavedProxyInput: {
        type: "object",
        required: ["type", "host", "port"],
        properties: {
          name: { type: "string" },
          type: { enum: ["http", "https", "socks5", "socks4", "ssh"] },
          host: { type: "string" },
          port: { type: "integer" },
          username: { type: ["string", "null"] },
          password: { type: ["string", "null"] },
          changeIpUrl: { type: ["string", "null"] },
          remark: { type: "string" },
        },
      },
      WebhookPayload: {
        type: "object",
        description: "POSTed to your URL. Header X-DiceLogin-Signature: t=<unix>,v1=<hex HMAC-SHA256 of \"<t>.<raw body>\" with the webhook secret>.",
        properties: {
          id: { type: "string" },
          event: { enum: [...EVENTS, "ping"] },
          createdAt: { type: "string", format: "date-time" },
          workspaceId: { type: "string" },
          data: { type: "object" },
        },
      },
    },
  },
  paths: {
    "/profiles": {
      get: op("List profiles (no passwords or cookies)", "profiles:read"),
      post: op("Create a profile", "profiles:write", body(ref("ProfileInput"))),
    },
    "/profiles/{id}": {
      parameters: [idParam],
      get: op("One profile with its secrets (423 PIN_REQUIRED if it has a PIN — unlock with /profiles/{id}/pin/verify and send X-Profile-Unlock)", "profiles:read"),
      patch: op("Change a profile — only the fields sent change (fingerprint field by field); null clears a field", "profiles:write", body(ref("ProfileInput"))),
      delete: op("Move a profile to the trash", "profiles:write"),
    },
    "/profiles/{id}/clone": { parameters: [idParam], post: op("Duplicate a profile", "profiles:write", body({ type: "object", properties: { count: { type: "integer" }, withCookies: { type: "boolean" }, namePattern: { type: "string" } } })) },
    "/profiles/bulk-create": {
      post: op("Create up to 500 profiles from a template or settings — each gets one of the newest browser versions and its user agent, unless the settings give them", "profiles:write", {
        ...body({
          type: "object",
          required: ["count", "namePattern", "proxies"],
          properties: {
            settings: ref("ProfileInput"),
            templateId: { type: "string", description: "Instead of settings" },
            count: { type: "integer", minimum: 1, maximum: 500 },
            namePattern: { type: "string", description: "{n} becomes 1, 2, 3 … e.g. \"Shop {n}\"" },
            groupId: { type: ["string", "null"] },
            proxies: {
              type: "object",
              required: ["mode"],
              properties: {
                mode: { enum: ["none", "base", "saved", "list"], description: "none, the settings' proxy, saved proxies in turn, or a pasted list in turn" },
                savedProxyIds: { type: "array", items: { type: "string" } },
                list: { type: "string", description: "One per line: host:port, host:port:user:pass or type://user:pass@host:port" },
              },
            },
          },
        }),
        responses: { "201": ok({ type: "object", properties: { created: { type: "array" }, failed: { type: "array" } } }, "Created"), ...errors },
      }),
    },
    "/profiles/bulk-edit": { post: op("Change some settings of many profiles", "profiles:write") },
    "/profiles/bulk-delete": { post: op("Move many profiles to the trash", "profiles:write", body({ type: "object", properties: { ids: { type: "array", items: { type: "string" } } } })) },
    "/profiles/bulk-update": { post: op("Move many profiles to a group, set their status, add or remove tags", "profiles:write", body({ type: "object", properties: { ids: { type: "array", items: { type: "string" } }, groupId: { type: ["string", "null"] }, statusId: { type: ["string", "null"] }, addTags: { type: "array", items: { type: "string" } }, removeTags: { type: "array", items: { type: "string" } } } })) },
    "/profiles/trash": { get: op("Profiles in the trash", "profiles:read") },
    "/profiles/trash/restore": { post: op("Bring profiles back from the trash (they count towards the plan's limit again)", "profiles:write", body(idList("ids"))) },
    "/profiles/trash/purge": { post: op("Delete profiles in the trash for good — ids, or all: true to empty it. Can't be undone", "profiles:write", body({ type: "object", properties: { ids: { type: "array", items: { type: "string" } }, all: { type: "boolean" } } })) },
    "/profiles/{id}/revisions": { parameters: [idParam], get: op("Earlier versions of a profile's settings: who changed what, and when", "profiles:read") },
    "/profiles/{id}/revisions/{revisionId}/restore": {
      parameters: [idParam, { name: "revisionId", in: "path", required: true, schema: { type: "string" } }],
      post: op("Go back to an earlier version (cookies stay as they are now)", "profiles:write"),
    },
    "/profiles/tags": { get: op("All tags in use", "profiles:read") },
    "/profiles/{id}/activity": { parameters: [idParam], get: op("Opens, closes and failed opens of a profile (last 100)", "profiles:read") },
    "/profiles/{id}/pin/verify": { parameters: [idParam], post: op("Unlock a profile protected with a PIN — returns a token for X-Profile-Unlock (8 hours)", "profiles:read", body({ type: "object", properties: { pin: { type: "string" } } })) },
    "/profiles/{id}/launch": {
      parameters: [idParam],
      post: op("Open the profile in the DiceLogin app on one of your computers (remote control must be on there)", "launch", {
        ...body({ type: "object", properties: { device_id: { type: "string" }, headless: { type: "boolean" } } }),
        responses: { "202": ok({ type: "object", properties: { commandId: { type: "string" }, deviceId: { type: "string" }, deviceName: { type: "string" } } }, "Sent to the computer"), ...errors },
      }),
    },
    "/profiles/{id}/stop": { parameters: [idParam], post: op("Close the profile on the computer it's open on", "launch") },
    "/devices": { get: op("Computers connected for remote control", "launch") },
    "/templates": { get: op("Profile templates", "profiles:read"), post: op("Save a template", "profiles:write") },
    "/statuses": { get: op("Profile statuses", "profiles:read"), post: op("Create a status", "profiles:write", body({ type: "object", required: ["name"], properties: { name: { type: "string" }, color: { type: "string" } } })) },
    "/statuses/{id}": { parameters: [idParam], patch: op("Rename or recolour a status", "profiles:write"), delete: op("Delete a status (profiles stay)", "profiles:write") },
    "/groups": { get: op("Groups", "groups:read"), post: op("Create a group", "groups:write", body({ type: "object", properties: { name: { type: "string" }, color: { type: "string" } } })) },
    "/groups/{id}": { parameters: [idParam], patch: op("Rename or recolour a group", "groups:write"), delete: op("Delete a group (profiles stay)", "groups:write") },
    "/proxies": { get: op("Saved proxies", "proxies:read"), post: op("Save a proxy", "proxies:write", body(ref("SavedProxyInput"))) },
    "/proxies/{id}": { parameters: [idParam], get: op("One saved proxy with its password", "proxies:read"), patch: op("Change a saved proxy (every profile using it follows)", "proxies:write", body(ref("SavedProxyInput"))) },
    "/proxies/import": { post: op("Import a list of proxies (one per line)", "proxies:write") },
    "/proxies/check": { post: op("Check saved proxies (exit IP, country, latency, ISP)", "proxies:write", body({ type: "object", properties: { ids: { type: "array", items: { type: "string" } } } })) },
    "/proxies/bulk-delete": { post: op("Delete saved proxies", "proxies:write") },
    "/proxies/{id}/assign": { parameters: [idParam], post: op("Use a saved proxy in profiles (up to 500)", "proxies:write", body(idList("profileIds"))) },
    "/proxy/check-proxy": { post: op("Check a proxy that isn't saved", "proxies:read", body(ref("SavedProxyInput"))) },
    "/usage": { get: op("Usage statistics (?days=1–365)", "profiles:read") },
    "/runs": {
      get: op("Recent runs with progress", "launch"),
      post: op("Start a run: a flow, a script, Cookie Robot (params.sites), open or close on many profiles (computers with tasks on pick it up)", "launch", body({ type: "object", required: ["kind", "profileIds"], properties: { kind: { enum: ["open", "close", "flow", "script", "cookies"] }, profileIds: { type: "array", items: { type: "string" } }, flowId: { type: "string" }, scriptName: { type: "string" }, params: { type: "object" }, deviceId: { type: "string" } } })),
    },
    "/runs/{id}": { parameters: [idParam], get: op("A run with each profile's status, result and log", "launch") },
    "/runs/{id}/cancel": { parameters: [idParam], post: op("Cancel what hasn't started", "launch") },
    "/flows": { get: op("Flows", "launch"), post: op("Create a flow (steps)", "launch") },
    "/flows/{id}": { parameters: [idParam], get: op("A flow", "launch"), patch: op("Change a flow", "launch"), delete: op("Delete a flow", "launch") },
    "/schedules": { get: op("Schedules", "launch"), post: op("Create a schedule", "launch") },
    "/schedules/{id}": { parameters: [idParam], put: op("Change a schedule", "launch"), delete: op("Delete a schedule", "launch") },
    "/webhooks": { get: op("Webhooks", "webhooks"), post: op("Add a webhook — the response has its signing secret, shown once", "webhooks", body({ type: "object", properties: { url: { type: "string" }, events: { type: "array", items: { enum: EVENTS } } } })) },
    "/webhooks/{id}": { parameters: [idParam], patch: op("Change a webhook (url, events, active)", "webhooks"), delete: op("Delete a webhook", "webhooks") },
    "/webhooks/{id}/test": { parameters: [idParam], post: op("Send a test ping now", "webhooks") },
    "/webhooks/{id}/deliveries": { parameters: [idParam], get: op("Last 50 deliveries", "webhooks") },
  },
  webhooks: { event: { post: { requestBody: { content: { "application/json": { schema: ref("WebhookPayload") } } }, responses: { "200": { description: "Any 2xx counts as delivered" } } } } },
});

export const openApiHandler: RequestHandler = (req, res) => {
  const base = `${req.protocol}://${req.get("host")}/api/v1`;
  res.json(openApiSpec(base));
};
