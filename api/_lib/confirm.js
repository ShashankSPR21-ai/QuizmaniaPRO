import crypto from "node:crypto";
import { getDb, getSigningSecret, requireUser } from "./admin.js";
import { assertMailConfigured, sendConfirmationEmail, describeMailError } from "./mailer.js";
import { originAllowed } from "./http.js";

export const COLLECTION = "email_confirmations";
export const LINK_TTL_MS = 24 * 60 * 60 * 1000;
export const RESEND_COOLDOWN_MS = 30 * 1000;
const ROLES = ["student", "lecturer"];

const b64 = (buf) => Buffer.from(buf).toString("base64url");

/** Link token = base64url(payload) + "." + HMAC-SHA256(payload). Tamper-proof, no storage needed to check it. */
export function signToken(payload, secret) {
  const body = b64(JSON.stringify(payload));
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyToken(token, secret, now = Date.now()) {
  const [body, sig, extra] = String(token || "").split(".");
  if (!body || !sig || extra !== undefined) return null;
  const expected = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let payload;
  try { payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")); } catch { return null; }
  if (!payload || typeof payload.exp !== "number" || now > payload.exp) return null;
  return payload;
}

function appBaseUrl(req) {
  const fixed = (process.env.APP_URL || "").trim().replace(/\/$/, "");
  if (fixed) return fixed;
  const origin = req.headers.origin;
  if (origin && originAllowed(req, origin)) return origin;
  throw Object.assign(new Error("No app URL"), {
    status: 400,
    userMessage: "Cannot work out the site address for the email link. Set APP_URL on the server (for example https://your-project.vercel.app).",
  });
}

/** POST /api/send-confirmation — caller must be signed in with Google. Emails them a one-time confirmation link. */
export async function sendConfirmation(req, res) {
  const decoded = await requireUser(req);
  const role = String(req.body?.role || "");
  if (!ROLES.includes(role)) return res.status(400).json({ success: false, error: "Choose Student or Lecturer." });
  const email = String(decoded.email || "").toLowerCase();
  if (!email) return res.status(400).json({ success: false, error: "Your Google account has no email address." });

  assertMailConfigured();
  const base = appBaseUrl(req);
  const db = await getDb();
  const ref = db.collection(COLLECTION).doc(decoded.uid);
  const now = Date.now();
  const nonce = crypto.randomBytes(16).toString("hex");

  // The cooldown check + new nonce are one transaction so double-clicks cannot send two emails.
  const reserved = await db.runTransaction(async (t) => {
    const snap = await t.get(ref);
    const existing = snap.exists ? snap.data() : null;
    if (existing?.confirmed && existing.email === email) return { already: true };
    if (existing?.sentAt && now - existing.sentAt < RESEND_COOLDOWN_MS) {
      return { wait: Math.ceil((RESEND_COOLDOWN_MS - (now - existing.sentAt)) / 1000) };
    }
    t.set(ref, { uid: decoded.uid, email, role, nonce, sentAt: now, confirmed: false });
    return { previous: existing };
  });
  if (reserved.already) return res.json({ success: true, alreadyConfirmed: true });
  if (reserved.wait) return res.status(429).json({ success: false, error: `Please wait ${reserved.wait}s before requesting another email.` });

  const token = signToken({ uid: decoded.uid, email, role, nonce, exp: now + LINK_TTL_MS }, await getSigningSecret());
  const link = `${base}/confirm-email?token=${encodeURIComponent(token)}`;
  try {
    await sendConfirmationEmail({ to: email, name: decoded.name || email.split("@")[0], link });
  } catch (err) {
    // a failed send must not start a cooldown or leave a usable link behind
    if (reserved.previous) await ref.set(reserved.previous).catch(() => {});
    else await ref.delete().catch(() => {});
    const { status, message } = describeMailError(err);
    console.error(`[confirm] Gmail send failed | code=${err?.code} | responseCode=${err?.responseCode} | ${err?.message}`);
    return res.status(status).json({ success: false, error: message });
  }
  res.json({ success: true });
}

/** POST /api/confirm-email — called by the page the emailed link opens. Needs no sign-in (the link is the proof). */
export async function confirmEmail(req, res) {
  const payload = verifyToken(req.body?.token, await getSigningSecret());
  if (!payload) return res.status(400).json({ success: false, error: "This confirmation link is invalid or has expired. Create your account again to get a new one." });

  const db = await getDb();
  const ref = db.collection(COLLECTION).doc(payload.uid);
  const snap = await ref.get();
  const doc = snap.exists ? snap.data() : null;
  if (!doc || doc.nonce !== payload.nonce || doc.email !== payload.email) {
    return res.status(400).json({ success: false, error: "This link was replaced by a newer email. Use the latest confirmation email." });
  }
  if (!doc.confirmed) await ref.update({ confirmed: true, confirmedAt: Date.now() });
  res.json({ success: true, email: doc.email, role: doc.role });
}
