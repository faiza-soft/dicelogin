import nodemailer from "nodemailer";

// DiceLogin verification-code email (table layout + inline style — email client-এ নিরাপদ)
type OtpEmailPurpose = "signup" | "reset";

const COPY: Record<OtpEmailPurpose, { title: string; body: string; ignore: string; subject: string }> = {
  signup: {
    title: "Your verification code",
    body: "Enter this code in DiceLogin to finish creating your account.",
    ignore: "${COPY[purpose].ignore}",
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
          <tr><td style="padding:28px 32px 0;font-size:18px;font-weight:600;">Dice<span style="color:#e5000f;">Login</span></td></tr>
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
