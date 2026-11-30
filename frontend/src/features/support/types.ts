export type TicketStatus = "open" | "pending" | "closed";

export type TicketSummary = {
  id: string;
  number: number;
  subject: string;
  category: string;
  status: TicketStatus;
  priority: "normal" | "high";
  lastMessageAt: string;
  createdAt: string;
};

export type TicketMessage = {
  id: string;
  fromStaff: boolean;
  internal?: boolean;
  authorEmail: string;
  body: string;
  createdAt: string;
};

export const CATEGORY_LABEL: Record<string, string> = {
  account: "Account",
  billing: "Billing",
  technical: "Technical",
  other: "Other",
};

/** Customer wording */
export const STATUS_FOR_CUSTOMER = {
  open: { label: "Waiting for us", tone: "info" },
  pending: { label: "Waiting for you", tone: "warning" },
  closed: { label: "Closed", tone: "neutral" },
} as const;

/** Staff wording */
export const STATUS_FOR_STAFF = {
  open: { label: "Needs reply", tone: "warning" },
  pending: { label: "Waiting for customer", tone: "info" },
  closed: { label: "Closed", tone: "neutral" },
} as const;
