import { sendNoticeEmail } from "../../shared/utils/sendEmail.js";
import { staffAlertEmail } from "./settings.js";

/**
 * Email the staff alert address (Admin → Settings, else BILLING_ALERT_EMAIL) about something that
 * needs a person: a new ticket, a customer's reply, an abuse report. Never blocks or fails the request.
 */
export const alertStaff = (subject: string, title: string, body: string, lines: string[], link: { path: string; label: string }) => {
  if (process.env.NODE_ENV === "test") return;
  void staffAlertEmail()
    .then((to) => (to ? sendNoticeEmail(to, subject, title, body, lines, link) : undefined))
    .catch((err) => console.error("staff alert email failed:", (err as Error).message));
};
