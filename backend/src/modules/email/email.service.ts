import nodemailer from "nodemailer";
import { siteUrl } from "../../shared/utils/siteUrl.js";
import AppError from "../../shared/errors/AppError.js";
import { verificationEmailTemplate } from "./templates.js";

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

export const sendVerificationEmail = async (
  email: string,
  token: string,
  userName?: string
) => {
  try {
    const verificationLink = `${siteUrl()}/verify-email?token=${token}`;

    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: email,
      subject: "Verify your email · DiceLogin",
      html: verificationEmailTemplate(
        verificationLink,
        userName
      ),
    });

    return true;
  } catch (error) {
    throw new AppError(
      "Failed to send verification email",
      500
    );
  }
};