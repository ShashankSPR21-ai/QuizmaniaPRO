// Firebase Admin helpers shared by the API routes (verifying ID tokens, writing server-only Firestore records).

const configError = (userMessage) => Object.assign(new Error(userMessage), { status: 500, userMessage });

export function parseServiceAccount(raw) {
  let text = String(raw || "").trim();
  if (!text) {
    throw configError("FIREBASE_SERVICE_ACCOUNT is not set. Add the Firebase service-account JSON to your environment variables (see VERCEL_DEPLOY.md).");
  }
  if (!text.startsWith("{")) {
    try { text = Buffer.from(text, "base64").toString("utf8"); } catch { /* fall through to the JSON error below */ }
  }
  let sa;
  try {
    sa = JSON.parse(text);
  } catch {
    throw configError("FIREBASE_SERVICE_ACCOUNT is not valid JSON. Paste the whole service-account key file as one value.");
  }
  if (!sa.project_id || !sa.client_email || !sa.private_key) {
    throw configError("FIREBASE_SERVICE_ACCOUNT is missing project_id, client_email or private_key. Download a fresh key from Firebase Console → Project settings → Service accounts.");
  }
  sa.private_key = String(sa.private_key).replace(/\\n/g, "\n");
  return sa;
}

let cached = null;
async function getAdmin() {
  if (cached) return cached;
  const sa = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
  const { initializeApp, getApps, cert } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");
  const { getAuth } = await import("firebase-admin/auth");
  const app = getApps()[0] || initializeApp({ credential: cert(sa) });
  cached = { db: getFirestore(app), auth: getAuth(app), secretSeed: sa.private_key };
  return cached;
}

export const getDb = async () => (await getAdmin()).db;

/** Verifies the Firebase ID token in the Authorization header and returns the decoded token. */
export async function requireUser(req) {
  const header = String(req.headers.authorization || "");
  const idToken = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!idToken) throw Object.assign(new Error("Not signed in."), { status: 401, userMessage: "Please sign in with Google first." });
  const { auth } = await getAdmin();
  try {
    return await auth.verifyIdToken(idToken);
  } catch {
    throw Object.assign(new Error("Bad token."), { status: 401, userMessage: "Your sign-in expired. Continue with Google again." });
  }
}

/** Secret used to sign confirmation links. CONFIRM_SECRET is preferred; otherwise it is derived from the service-account key. */
export async function getSigningSecret() {
  if (process.env.CONFIRM_SECRET) return process.env.CONFIRM_SECRET;
  return (await getAdmin()).secretSeed;
}
