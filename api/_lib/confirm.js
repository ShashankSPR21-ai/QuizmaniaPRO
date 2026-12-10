import { getDb, requireUser } from "./admin.js";

export const COLLECTION = "email_confirmations";
const ROLES = ["student", "lecturer"];

/**
 * Email verification links are sent directly by Firebase Authentication on the client.
 * This handler only records/reads confirmation state in Firestore when requested.
 */
export async function sendConfirmation(req, res) {
  try {
    const decoded = await requireUser(req);
    const role = String(req.body?.role || "student");
    if (!ROLES.includes(role)) {
      return res.status(400).json({ success: false, error: "Choose Student or Lecturer." });
    }

    const email = String(decoded.email || "").toLowerCase();
    if (!email) {
      return res.status(400).json({ success: false, error: "Your account has no email address." });
    }

    const db = await getDb();
    const ref = db.collection(COLLECTION).doc(decoded.uid);
    const now = Date.now();
    const isVerified = Boolean(decoded.email_verified);

    await ref.set(
      {
        uid: decoded.uid,
        email,
        role,
        provider: "firebase_auth",
        confirmed: isVerified,
        updatedAt: now,
      },
      { merge: true }
    );

    return res.json({
      success: true,
      provider: "firebase",
      emailVerified: isVerified,
    });
  } catch (err) {
    const status = err?.status || 500;
    return res.status(status).json({
      success: false,
      error: err?.userMessage || err?.message || "Could not update email confirmation status.",
    });
  }
}

/**
 * Confirms whether the signed-in Firebase user's email is verified and records it in Firestore.
 */
export async function confirmEmail(req, res) {
  try {
    const decoded = await requireUser(req);
    const email = String(decoded.email || "").toLowerCase();
    const isVerified = Boolean(decoded.email_verified);

    if (!isVerified) {
      return res.status(400).json({
        success: false,
        error: "Your email is not verified yet. Click the verification link from Firebase first.",
      });
    }

    const db = await getDb();
    const ref = db.collection(COLLECTION).doc(decoded.uid);
    await ref.set(
      {
        uid: decoded.uid,
        email,
        provider: "firebase_auth",
        confirmed: true,
        confirmedAt: Date.now(),
      },
      { merge: true }
    );

    return res.json({
      success: true,
      provider: "firebase",
      email,
      emailVerified: true,
    });
  } catch (err) {
    const status = err?.status || 500;
    return res.status(status).json({
      success: false,
      error: err?.userMessage || err?.message || "Could not verify email confirmation.",
    });
  }
}