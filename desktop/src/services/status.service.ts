import api from "@/lib/api";
import type { GroupColor } from "@/services/group.service";

// Profile statuses — /api/statuses ("New", "Active", "Banned"…); set on profiles with bulkUpdateProfiles

export type ProfileStatus = { id: string; name: string; color: GroupColor };
export type StatusInput = { name: string; color: GroupColor };

export const listStatuses = async (): Promise<ProfileStatus[]> => (await api.get("/statuses")).data.statuses ?? [];

export const saveStatus = async (id: string | null, input: StatusInput): Promise<ProfileStatus> =>
  (id ? await api.patch(`/statuses/${id}`, input) : await api.post("/statuses", input)).data.status;

export const deleteStatus = async (id: string) => api.delete(`/statuses/${id}`);

export const setFavorite = async (profileId: string, favorite: boolean) => api.put(`/profiles/${profileId}/favorite`, { favorite });
