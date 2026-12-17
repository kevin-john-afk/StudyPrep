import nodemailer from "nodemailer";

function getSmtpConfig(env = process.env) {
  const host = env.SMTP_HOST?.trim();
  const port = Number(env.SMTP_PORT || 587);
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS;
  const from = env.SMTP_FROM?.trim();
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !user || !pass || !from) {
    return null;
  }
  const secure = env.SMTP_SECURE === "true" || port === 465;
  return { host, port, user, pass, from, secure };
}

export function isPasswordResetEmailConfigured(env = process.env) {
  return Boolean(getSmtpConfig(env));
}

export async function sendPasswordResetCode({ to, code }) {
  const config = getSmtpConfig();
  if (!config) {
    throw new Error("Password reset email is not configured.");
  }

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: !config.secure,
    auth: { user: config.user, pass: config.pass },
    tls: { minVersion: "TLSv1.2" },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  await transporter.sendMail({
    from: config.from,
    to,
    subject: "Your StudyPrep password reset code",
    text: [
      `Your StudyPrep password reset code is: ${code}`,
      "",
      "This code expires in 15 minutes and can be used once.",
      "If you did not request a password reset, you can ignore this email.",
      "Do not share this code with anyone.",
    ].join("\n"),
  });
}
