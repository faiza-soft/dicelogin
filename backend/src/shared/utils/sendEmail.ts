import nodemailer from "nodemailer";
import { siteUrl } from "./siteUrl.js";

/** The top of every email: the website's banner and logo (served by the website; dark fallback when images are off) */
const emailHeader = () => {
  const site = siteUrl();
  return `<tr><td bgcolor="#0b0b0e" background="${site}/images/email-header.jpg" style="background:#0b0b0e url('${site}/images/email-header.jpg') center / cover no-repeat;border-radius:12px 12px 0 0;padding:26px 32px;"><img src="${site}/brand/dicelogin-logo-dark.png" width="152" height="36" alt="DiceLogin" style="display:block;border:0;width:152px;height:36px;color:#f4f4f5;font-size:18px;font-weight:600;"></td></tr>`;
};

// DiceLogin verification-code email (table layout + inline style — email client-এ নিরাপদ)
type OtpEmailPurpose = "signup" | "reset";

const COPY: Record<OtpEmailPurpose, { title: string; body: string; ignore: string; subject: string }> = {
  signup: {
    title: "Your verification code",
    body: "Enter this code in DiceLogin to finish creating your account.",
    ignore: "If you didn't try to create a DiceLogin account, you can ignore this email.",
    subject: "is your DiceLogin verification code",
  },
  reset: {
    title: "Reset your password",
    body: "Enter this code in DiceLogin to choose a new password.",
    ignore: "If you didn't ask to reset your password, ignore this email — your password stays the same.",
    subject: "is your DiceLogin password reset code",
  },
};

const otpEmailHtml = (otp: string, purpose: OtpEmailPurpose) => `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f6f6f7;font-family:'Segoe UI',Arial,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f6f7;padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;">
          ${emailHeader()}
          <tr><td style="padding:20px 32px 0;">
            <h1 style="margin:0;font-size:20px;font-weight:600;">${COPY[purpose].title}</h1>
            <p style="margin:8px 0 0;color:#71717a;font-size:14px;line-height:1.5;">${COPY[purpose].body}</p>
          </td></tr>
          <tr><td style="padding:24px 32px;">
            <div style="background:#fdeced;border-radius:8px;padding:18px;text-align:center;font-size:32px;font-weight:700;letter-spacing:10px;color:#e5000f;font-family:Consolas,monospace;">${otp}</div>
            <p style="margin:12px 0 0;color:#71717a;font-size:13px;">The code expires in 5 minutes.</p>
          </td></tr>
          <tr><td style="padding:0 32px 28px;color:#a1a1aa;font-size:12px;line-height:1.5;border-top:1px solid #e4e4e7;padding-top:16px;">
            ${COPY[purpose].ignore}
          </td></tr>
        </table>
        <p style="color:#a1a1aa;font-size:12px;margin:16px 0 0;">© ${new Date().getFullYear()} DiceLogin</p>
      </td></tr>
    </table>
  </body>
</html>`;

export const sendEmail = async (to: string, otp: string, purpose: OtpEmailPurpose = "signup") => {
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });

  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject: `${otp} ${COPY[purpose].subject}`,
    text: `${COPY[purpose].body} Code: ${otp} (expires in 5 minutes).`,
    html: otpEmailHtml(otp, purpose),
  });
};

/** Sign-up asked for an email that already has an account — no code, just how to get back in */
export const sendAccountExistsEmail = async (to: string) => {
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });
  const site = siteUrl();
  const body = "Someone — probably you — tried to create a DiceLogin account with this email. You already have one, so no new account was made.";
  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject: "You already have a DiceLogin account",
    text: `${body}

Sign in: ${site}/login
Forgot your password? ${site}/forgot-password

If it wasn't you, you can ignore this email.`,
    html: `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f6f6f7;font-family:'Segoe UI',Arial,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f6f7;padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;">
          ${emailHeader()}
          <tr><td style="padding:20px 32px 0;">
            <h1 style="margin:0;font-size:20px;font-weight:600;">You already have an account</h1>
            <p style="margin:8px 0 0;color:#52525b;font-size:14px;line-height:1.6;">${escapeHtml(body)}</p>
          </td></tr>
          <tr><td style="padding:20px 32px 28px;">
            <p style="margin:0;"><a href="${escapeHtml(site)}/login" style="color:#e5000f;font-weight:600;font-size:14px;">Sign in</a>
            <span style="color:#a1a1aa;">&nbsp;·&nbsp;</span>
            <a href="${escapeHtml(site)}/forgot-password" style="color:#e5000f;font-weight:600;font-size:14px;">Reset your password</a></p>
          </td></tr>
          <tr><td style="padding:16px 32px 28px;color:#a1a1aa;font-size:12px;line-height:1.5;border-top:1px solid #e4e4e7;">
            If it wasn't you, you can ignore this email — your account hasn't changed.
          </td></tr>
        </table>
        <p style="color:#a1a1aa;font-size:12px;margin:16px 0 0;">© ${new Date().getFullYear()} DiceLogin</p>
      </td></tr>
    </table>
  </body>
</html>`,
  });
};

// ─── Team invite ─────────────────────────────────────────────

const ROLE_TEXT: Record<string, string> = {
  ADMIN: "an admin — you can manage profiles, groups, proxies and members",
  MANAGER: "a manager — you can create and edit profiles in the groups you're given",
  MEMBER: "a member — you can open the profiles in the groups you're given",
};

const escapeHtml = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** "X invited you" — accept করতে DiceLogin-এ এই email দিয়ে login করে Team page */
export const sendInviteEmail = async (to: string, ownerEmail: string, role: string) => {
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });
  const owner = escapeHtml(ownerEmail);
  const roleText = ROLE_TEXT[role] ?? "a member";
  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject: `${ownerEmail} invited you to their DiceLogin team`,
    text: `${ownerEmail} invited you to join their DiceLogin team as ${roleText}. Sign in to DiceLogin with ${to} (or create an account with this email) and open Team to accept.`,
    html: `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f6f6f7;font-family:'Segoe UI',Arial,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f6f7;padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;">
          ${emailHeader()}
          <tr><td style="padding:20px 32px 0;">
            <h1 style="margin:0;font-size:20px;font-weight:600;">You're invited to a team</h1>
            <p style="margin:8px 0 0;color:#52525b;font-size:14px;line-height:1.6;"><strong>${owner}</strong> invited you to join their DiceLogin team as ${escapeHtml(roleText)}.</p>
          </td></tr>
          <tr><td style="padding:20px 32px 28px;">
            <p style="margin:0;color:#52525b;font-size:14px;line-height:1.6;">Sign in to DiceLogin with <strong>${escapeHtml(to)}</strong> — or create an account with this email — then open <strong>Team</strong> and choose <strong>Accept</strong>.</p>
          </td></tr>
          <tr><td style="padding:16px 32px 28px;color:#a1a1aa;font-size:12px;line-height:1.5;border-top:1px solid #e4e4e7;">
            If you don't know ${owner}, you can ignore this email.
          </td></tr>
        </table>
        <p style="color:#a1a1aa;font-size:12px;margin:16px 0 0;">© ${new Date().getFullYear()} DiceLogin</p>
      </td></tr>
    </table>
  </body>
</html>`,
  });
};

// ─── Security alerts ─────────────────────────────────────────

/** "New sign-in", "Password changed" … — a short notice with the details and what to do if it wasn't you */
export const sendSecurityEmail = async (to: string, subject: string, title: string, body: string, lines: string[]) => {
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });
  const site = siteUrl();
  const advice = "If this wasn't you, change your password now and sign out other devices in Account → Security.";
  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject,
    text: `${body}\n\n${lines.join("\n")}\n\n${advice}\n${site}/account/security`,
    html: `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f6f6f7;font-family:'Segoe UI',Arial,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f6f7;padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;">
          ${emailHeader()}
          <tr><td style="padding:20px 32px 0;">
            <h1 style="margin:0;font-size:20px;font-weight:600;">${escapeHtml(title)}</h1>
            <p style="margin:8px 0 0;color:#52525b;font-size:14px;line-height:1.6;">${escapeHtml(body)}</p>
          </td></tr>
          <tr><td style="padding:16px 32px 0;">
            ${lines.map((l) => `<p style="margin:0 0 4px;color:#52525b;font-size:13px;font-family:Consolas,monospace;">${escapeHtml(l)}</p>`).join("")}
          </td></tr>
          <tr><td style="padding:20px 32px 28px;">
            <p style="margin:0;color:#52525b;font-size:14px;line-height:1.6;">${escapeHtml(advice)}</p>
            <p style="margin:12px 0 0;"><a href="${escapeHtml(site)}/account/security" style="color:#e5000f;font-weight:600;font-size:14px;">Open Account → Security</a></p>
          </td></tr>
          <tr><td style="padding:16px 32px 28px;color:#a1a1aa;font-size:12px;line-height:1.5;border-top:1px solid #e4e4e7;">
            You get these emails because security alerts are on. You can turn them off in Account → Security.
          </td></tr>
        </table>
        <p style="color:#a1a1aa;font-size:12px;margin:16px 0 0;">© ${new Date().getFullYear()} DiceLogin</p>
      </td></tr>
    </table>
  </body>
</html>`,
  });
};

/** A plain notice (billing and the like): a title, a sentence, a few detail lines and one link */
export const sendNoticeEmail = async (
  to: string,
  subject: string,
  title: string,
  body: string,
  lines: string[],
  link: { path: string; label: string },
) => {
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });
  const url = `${siteUrl()}${link.path}`;
  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject,
    text: `${body}\n\n${lines.join("\n")}\n\n${link.label}: ${url}`,
    html: `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f6f6f7;font-family:'Segoe UI',Arial,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f6f7;padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;">
          ${emailHeader()}
          <tr><td style="padding:20px 32px 0;">
            <h1 style="margin:0;font-size:20px;font-weight:600;">${escapeHtml(title)}</h1>
            <p style="margin:8px 0 0;color:#52525b;font-size:14px;line-height:1.6;">${escapeHtml(body)}</p>
          </td></tr>
          <tr><td style="padding:16px 32px 0;">
            ${lines.map((l) => `<p style="margin:0 0 4px;color:#52525b;font-size:13px;font-family:Consolas,monospace;word-break:break-all;">${escapeHtml(l)}</p>`).join("")}
          </td></tr>
          <tr><td style="padding:20px 32px 28px;">
            <a href="${escapeHtml(url)}" style="color:#e5000f;font-weight:600;font-size:14px;">${escapeHtml(link.label)}</a>
          </td></tr>
        </table>
        <p style="color:#a1a1aa;font-size:12px;margin:16px 0 0;">© ${new Date().getFullYear()} DiceLogin</p>
      </td></tr>
    </table>
  </body>
</html>`,
  });
};

/** A letter from DiceLogin staff (Admin → Emails, or an email to one customer): plain text, a blank line between paragraphs */
export const messageEmailHtml = (subject: string, body: string, unsubscribeUrl?: string) => {
  const paragraph = (p: string) =>
    escapeHtml(p)
      .replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => `<a href="${u}" style="color:#e5000f;">${u}</a>`)
      .replace(/\n/g, "<br>");
  const paragraphs = body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p style="margin:0 0 14px;color:#3f3f46;font-size:14px;line-height:1.65;">${paragraph(p)}</p>`)
    .join("");
  const footer = unsubscribeUrl
    ? `You get news from DiceLogin because you have an account. <a href="${escapeHtml(unsubscribeUrl)}" style="color:#71717a;">Unsubscribe</a>`
    : "You get this email because you have a DiceLogin account.";
  return `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f6f6f7;font-family:'Segoe UI',Arial,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f6f7;padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;">
          ${emailHeader()}
          <tr><td style="padding:24px 32px 6px;">
            <h1 style="margin:0 0 16px;font-size:20px;font-weight:600;">${escapeHtml(subject)}</h1>
            ${paragraphs}
          </td></tr>
          <tr><td style="padding:14px 32px 24px;color:#a1a1aa;font-size:12px;line-height:1.5;border-top:1px solid #e4e4e7;">
            ${footer}
          </td></tr>
        </table>
        <p style="color:#a1a1aa;font-size:12px;margin:16px 0 0;">© ${new Date().getFullYear()} DiceLogin</p>
      </td></tr>
    </table>
  </body>
</html>`;
};

/** Send a staff letter. Tests never send: the letters wait in testOutbox instead. */
export const testOutbox: { to: string; subject: string; text: string }[] = [];
export const sendMessageEmail = async (to: string, subject: string, body: string, unsubscribeUrl?: string) => {
  const text = unsubscribeUrl ? `${body}\n\n—\nUnsubscribe from DiceLogin news: ${unsubscribeUrl}` : body;
  if (process.env.NODE_ENV === "test") {
    if (to.startsWith("bounce")) throw new Error("Mailbox not found");
    testOutbox.push({ to, subject, text });
    return;
  }
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });
  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject,
    text,
    html: messageEmailHtml(subject, body, unsubscribeUrl),
    ...(unsubscribeUrl ? { list: { unsubscribe: unsubscribeUrl } } : {}),
  });
};
