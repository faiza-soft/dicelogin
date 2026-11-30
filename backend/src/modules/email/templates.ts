export const verificationEmailTemplate = (
  verificationLink: string,
  userName?: string
) => {
  return `
    <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: auto;">
      <h2 style="margin-bottom: 16px;">
        Verify Your Email
      </h2>

      <p>
        Hello ${userName || "User"},
      </p>

      <p>
        Thank you for signing up. Please verify your email address by clicking the button below.
      </p>

      <a
        href="${verificationLink}"
        style="
          display: inline-block;
          margin-top: 16px;
          padding: 12px 20px;
          background: #000;
          color: #fff;
          text-decoration: none;
          border-radius: 6px;
        "
      >
        Verify Email
      </a>

      <p style="margin-top: 20px;">
        If you did not create this account, you can safely ignore this email.
      </p>

      <hr style="margin: 24px 0;" />

      <p style="font-size: 12px; color: #666;">
        The DiceLogin team
      </p>
    </div>
  `;
};