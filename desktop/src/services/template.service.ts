import api from "@/lib/api";
import type { ProfileSettings } from "@/store/createNewProfileStore";

export type ProfileTemplate = { id: string; name: string; settings: ProfileSettings; createdBy: string; createdAt: string };

export const listTemplates = async (): Promise<ProfileTemplate[]> => (await api.get("/templates")).data.templates ?? [];

export const templateFromProfile = async (name: string, profileId: string): Promise<ProfileTemplate> =>
  (await api.post("/templates", { name, profileId })).data.template;

export const templateFromSettings = async (name: string, settings: ProfileSettings): Promise<ProfileTemplate> =>
  (await api.post("/templates", { name, settings })).data.template;

export const deleteTemplate = async (id: string) => (await api.delete(`/templates/${id}`)).data;

export const cloneProfile = async (id: string, input: { count: number; withCookies: boolean }) =>
  (await api.post<{ created: { id: string; name: string }[] }>(`/profiles/${id}/clone`, input)).data.created;

export type BulkCreateInput = {
  templateId?: string;
  settings?: ProfileSettings;
  count: number;
  namePattern: string;
  groupId?: string | null;
  proxies: { mode: "none" | "base" | "saved" | "list"; savedProxyIds?: string[]; list?: string };
};

export const bulkCreateProfiles = async (input: BulkCreateInput) =>
  (await api.post<{ created: { id: string; name: string }[]; failed: { n: number; reason: string }[] }>("/profiles/bulk-create", input)).data;

export type BulkEdit = {
  ids: string[];
  remark?: { mode: "replace" | "append"; text: string };
  proxy?: { mode: "none" } | { mode: "saved"; savedProxyId: string };
  fingerprint?: Partial<{
    webrtc: string;
    timezone: string;
    timezoneCustom: string | null;
    location: string;
    language: string;
    customLanguage: string;
  }>;
  tabs?: { mode: "append" | "replace"; urls: string[] };
  clearOnClose?: "none" | "cookies" | "cache" | "all";
  cloudSync?: boolean;
  /** extra protection on (DiceCore profiles only) or off */
  protection?: boolean;
};

export const bulkEditProfiles = async (edit: BulkEdit) => (await api.post<{ updated: number }>("/profiles/bulk-edit", edit)).data;

export const logCookiesEvent = (id: string, action: "export" | "edit", count: number, format?: string) =>
  api.post(`/profiles/${id}/cookies-event`, { action, count, format }).catch(() => undefined);
