import nodemailer from "nodemailer";
import { env } from "./env";

export const mailEnabled = () => Boolean(env().SMTP_URL && env().MAIL_FROM);

export async function sendMail(to: string, subject: string, text: string) {
  if (!mailEnabled()) throw new Error("SMTP_URL and MAIL_FROM are not set");
  await nodemailer.createTransport(env().SMTP_URL).sendMail({ from: env().MAIL_FROM, to, subject, text });
}
