import api from "@/lib/api";

// Groups — /api/groups; Tags ও bulk change — /api/profiles

export const GROUP_COLORS = ["slate", "red", "orange", "amber", "green", "teal", "blue", "violet", "pink"] as const;
export type GroupColor = (typeof GROUP_COLORS)[number];

/** Tailwind-কে পুরো class নাম দেখাতে হয়, তাই map */
export const GROUP_DOT: Record<GroupColor, string> = {
  slate: "bg-slate-500",
  red: "bg-red-500",
  orange: "bg-orange-500",
  amber: "bg-amber-500",
  green: "bg-green-600",
  teal: "bg-teal-500",
  blue: "bg-blue-500",
  violet: "bg-violet-500",
  pink: "bg-pink-500",
};

export const groupDot = (color: string | null | undefined) => GROUP_DOT[(color as GroupColor) ?? "slate"] ?? GROUP_DOT.slate;

export type ProfileGroup = {
  id: string;
  name: string;
  color: GroupColor;
  remark: string;
  createdAt: string;
  profileCount: number;
};

export type GroupInput = { name: string; color: GroupColor; remark?: string };
export type TagCount = { tag: string; count: number };

export const listGroups = async (): Promise<{ groups: ProfileGroup[]; ungrouped: number }> => {
  const { data } = await api.get("/groups");
  return { groups: data.groups ?? [], ungrouped: data.ungrouped ?? 0 };
};

export const createGroup = async (input: GroupInput): Promise<ProfileGroup> =>
  ({ ...(await api.post("/groups", input)).data.group, profileCount: 0 });

export const updateGroup = async (id: string, input: GroupInput) => (await api.patch(`/groups/${id}`, input)).data.group;

export const deleteGroup = async (id: string) => (await api.delete(`/groups/${id}`)).data;

export const listTags = async (): Promise<TagCount[]> => (await api.get("/profiles/tags")).data.tags ?? [];

/** groupId: undefined = বদলায় না, null = No group */
export const bulkUpdateProfiles = async (
  ids: string[],
  change: { groupId?: string | null; statusId?: string | null; addTags?: string[]; removeTags?: string[] },
): Promise<{ updated: number }> => (await api.post("/profiles/bulk-update", { ids, ...change })).data;

export const TAG_MAX_LENGTH = 30;
export const MAX_TAGS = 20;
