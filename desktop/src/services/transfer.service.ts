import api from "@/lib/api";

// Profile transfer — /api/transfers: move profiles to another DiceLogin account

export type TransferStatus = "pending" | "moving" | "done" | "declined" | "cancelled" | "expired" | "failed";

export type Transfer = {
  id: string;
  createdAt: string;
  fromUserId: string;
  fromEmail: string;
  createdBy: string;
  toEmail: string;
  status: TransferStatus;
  withData: boolean;
  profileIds: string[];
  profiles: { id: string; name: string; number: number; cloudCopy?: boolean }[];
  expiresAt: string;
  finishedAt: string | null;
  error: string;
};

export type TransferLists = {
  incoming: Transfer[];
  outgoing: Transfer[];
  /** incoming offers waiting for an answer */
  waiting: number;
  /** this workspace's profiles waiting to move (or moving) — they can't be opened */
  inTransfer: string[];
  /** this workspace's profiles moved to another account lately — their browser data leaves this computer */
  movedAway: string[];
};

export const listTransfers = async (): Promise<TransferLists> => {
  const { data } = await api.get("/transfers");
  return { incoming: data.incoming ?? [], outgoing: data.outgoing ?? [], waiting: data.waiting ?? 0, inTransfer: data.inTransfer ?? [], movedAway: data.movedAway ?? [] };
};

export const sendTransfer = async (input: { email: string; profileIds: string[]; withData: boolean; password: string; code?: string }) => {
  const { data } = await api.post("/transfers", input);
  return data as { transfer: Transfer; noCloudCopy: string[] };
};

/** Before sending: which profiles have no cloud backup (only their settings would move) */
export const checkTransfer = async (profileIds: string[]) => {
  const { data } = await api.post("/transfers/check", { profileIds });
  return (data.noCloudCopy ?? []) as string[];
};

export const answerTransfer = async (id: string, action: "accept" | "decline" | "cancel") => {
  const { data } = await api.post(`/transfers/${id}/${action}`);
  return data.transfer as Transfer;
};

export const STATUS_LABEL: Record<TransferStatus, string> = {
  pending: "Waiting",
  moving: "Moving…",
  done: "Done",
  declined: "Declined",
  cancelled: "Cancelled",
  expired: "Expired",
  failed: "Failed",
};
