import nodemailer from "nodemailer";

const escapeHtml = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const userError = (status, userMessage) => Object.assign(new Error(userMessage), { status, userMessage });

function credentials() {
  // GMAIL_* are the current names; OTP_GMAIL_* still work so existing deployments keep running.
  const user = (process.env.GMAIL_USER || process.env.OTP_GMAIL_USER || "").trim();
  // Google shows app passwords as "abcd efgh ijkl mnop"; the spaces are not part of the password.
  const pass = (process.env.GMAIL_APP_PASSWORD || process.env.OTP_GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  return { user, pass };
}

/** Throws a descriptive error when the Gmail settings are missing. */
export function assertMailConfigured() {
  const { user, pass } = credentials();
  const missing = [!user && "GMAIL_USER", !pass && "GMAIL_APP_PASSWORD"].filter(Boolean);
  if (missing.length) {
    throw userError(
      500,
      `Email service is not configured: ${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} missing on the server. Add ${missing.length > 1 ? "them" : "it"} to your Vercel environment variables (or the local .env file) and redeploy/restart.`
    );
  }
}

let cached = { key: "", transporter: null };
function getTransporter() {
  assertMailConfigured();
  const { user, pass } = credentials();
  const host = (process.env.SMTP_HOST || "smtp.gmail.com").trim();
  const port = Number(process.env.SMTP_PORT) || 465;
  const key = `${host}:${port}:${user}:${pass}`;
  if (cached.key !== key) {
    cached = {
      key,
      transporter: nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      }),
    };
  }
  return cached.transporter;
}

export async function sendConfirmationEmail({ to, name, link }) {
  const { user } = credentials();
  const safeName = String(name || "").slice(0, 80);
  await getTransporter().sendMail({
    from: `"Quizmania" <${user}>`,
    to,
    subject: "Confirm your Quizmania account",
    text: `Hi ${safeName || "there"}, confirm your email to finish creating your Quizmania account: ${link}\n\nThe link works for 24 hours. If you didn't sign up, ignore this email.`,
    html: `
        <div style="font-family:sans-serif;padding:24px;border:1px solid #e2e8f0;border-radius:14px;max-width:460px;">
          <h2 style="color:#1f3a5f;margin-top:0;">Confirm your Quizmania account</h2>
          <p>Hi <strong>${escapeHtml(safeName) || "there"}</strong>,</p>
          <p>Thanks for signing up with Google. Confirm your email, then you will create a password for signing in.</p>
          <p style="text-align:center;margin:24px 0;"><a href="${escapeHtml(link)}" style="background:#1f3a5f;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600;display:inline-block;">Confirm my email</a></p>
          <p style="font-size:12px;color:#64748b;">The link works for 24 hours. If the button does not work, paste this into your browser:<br>${escapeHtml(link)}</p>
          <p style="font-size:12px;color:#64748b;">If you didn't sign up, you can ignore this email.</p>
        </div>`,
  });
}

/** Turns a Nodemailer/SMTP error into an HTTP status + a message the person can act on. */
export function describeMailError(err) {
  if (err?.userMessage) return { status: err.status || 500, message: err.userMessage };
  const code = String(err?.code || "");
  const response = String(err?.response || "");
  const detail = String(err?.message || "Unknown error").slice(0, 200);

  if (code === "EAUTH" || [534, 535].includes(err?.responseCode)) {
    return {
      status: 500,
      message:
        "Gmail rejected the login. Use GMAIL_USER = your full Gmail address and GMAIL_APP_PASSWORD = a 16-character App Password (Google Account → Security → 2-Step Verification → App passwords), not your normal password.",
    };
  }
  if (/quota|limit exceeded|rate limit|5\.4\.5|4\.2\.1/i.test(response)) {
    return { status: 503, message: "Gmail's daily sending limit was reached. Try again later (limits reset after 24 hours)." };
  }
  if (code === "EENVELOPE") {
    return { status: 400, message: "Gmail rejected that recipient address. Check the email and try again." };
  }
  if (["ECONNECTION", "ETIMEDOUT", "ESOCKET", "EDNS", "ECONNREFUSED", "ENOTFOUND"].includes(code)) {
    return { status: 502, message: `Could not reach the Gmail SMTP server (${code}). Try again in a moment.` };
  }
  return { status: 502, message: `Could not send the email via Gmail (${code || "error"}): ${detail}` };
}
