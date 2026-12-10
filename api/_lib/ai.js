// Gemini proxy + Firebase sign-in check (ported from the old Express server, same behaviour and response shapes).

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const SERVER_FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];

// Vercel stops a function at its maxDuration (60s in vercel.json). Answer with JSON a little earlier instead of being cut off.
const budgetMs = () => Number(process.env.AI_BUDGET_MS) || (process.env.VERCEL ? 55000 : 230000);

const geminiKey = () => process.env.GEMINI_API_KEY || "";
const firebaseWebKey = () => process.env.FIREBASE_WEB_API_KEY || process.env.VITE_FIREBASE_API_KEY || "";
// Set AI_REQUIRE_AUTH=false only for local experiments.
const requireAuth = () => String(process.env.AI_REQUIRE_AUTH ?? "true").toLowerCase() !== "false";

// Verifies the Firebase ID token the browser sends (cached 5 minutes per warm instance).
const tokenCache = new Map();
async function verifyFirebaseToken(token) {
  const cached = tokenCache.get(token);
  if (cached && cached.expiresAt > Date.now()) return cached.uid;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebKey())}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: token }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) return null;
  const uid = (await r.json())?.users?.[0]?.localId || null;
  if (uid) {
    if (tokenCache.size > 2000) tokenCache.clear();
    tokenCache.set(token, { uid, expiresAt: Date.now() + 5 * 60 * 1000 });
  }
  return uid;
}

/** Returns true when the caller may continue; otherwise it has already answered. */
export async function requireSignedIn(req, res) {
  if (!requireAuth()) return true;
  if (!firebaseWebKey()) {
    res.status(500).json({ error: "Server is missing FIREBASE_WEB_API_KEY, so it cannot verify sign-in. Set it (or AI_REQUIRE_AUTH=false for local testing)." });
    return false;
  }
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    res.status(401).json({ error: "Please sign in to use the AI assistant." });
    return false;
  }
  try {
    const uid = await verifyFirebaseToken(token);
    if (!uid) {
      res.status(401).json({ error: "Your session expired. Please sign in again." });
      return false;
    }
    req.uid = uid;
    return true;
  } catch (err) {
    console.error("Token check failed:", err.message);
    res.status(502).json({ error: "Could not verify your sign-in right now. Try again." });
    return false;
  }
}

export async function handleAi(req, res) {
  const GEMINI_KEY = geminiKey();
  if (!GEMINI_KEY) return res.status(500).json({ error: "GEMINI_API_KEY is not set on the server." });
  const { model, payload } = req.body || {};
  if (typeof model !== "string" || !/^[a-z0-9.\-_]+$/i.test(model) || !payload || typeof payload !== "object" || Array.isArray(payload)) {
    return res.status(400).json({ error: "Bad request" });
  }

  // Only keep supported active models for this key; skip deprecated 2.5 models automatically
  const cleanedRequested = /^gemini-2\.5-/i.test(model) ? "gemini-3.5-flash-lite" : model;
  const modelsToTry = Array.from(new Set([cleanedRequested, ...SERVER_FALLBACK_MODELS]));

  const deadline = Date.now() + budgetMs();
  const remaining = () => deadline - Date.now();
  const outOfTime = () => res.status(504).json({ error: { message: "Gemini took too long to answer. Try fewer questions or a smaller page range." } });

  let lastStatus = 502;
  let lastResponseBody = { error: { message: "All Gemini models failed." } };

  for (const currentModel of modelsToTry) {
    const maxAttempts = 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      if (remaining() < 4000) return outOfTime();
      try {
        const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(Math.min(110000, remaining() - 1500)),
        });

        const responseText = await upstream.text();
        let responseBody;
        try {
          responseBody = responseText ? JSON.parse(responseText) : {};
        } catch {
          responseBody = { error: { message: responseText.slice(0, 1000) || "Gemini returned a non-JSON response." } };
        }

        if (upstream.ok) return res.status(upstream.status).json(responseBody);

        lastStatus = upstream.status;
        lastResponseBody = responseBody;

        const providerMessage = String(responseBody?.error?.message || responseBody?.error || `HTTP ${upstream.status}`)
          .replaceAll(GEMINI_KEY, "[redacted]")
          .slice(0, 700);
        console.warn(`[AI] Gemini request failed | model=${currentModel} | status=${upstream.status} | attempt=${attempt}/${maxAttempts} | ${providerMessage}`);

        if ([400, 401, 403].includes(upstream.status)) return res.status(upstream.status).json(responseBody);
        if (upstream.status === 404) break;

        const transient = [429, 502, 503, 504].includes(upstream.status);
        const backoff = 2000 * attempt + Math.floor(Math.random() * 600);
        if (transient && attempt < maxAttempts && remaining() > backoff + 6000) {
          await wait(backoff);
          continue;
        }
        break;
      } catch (err) {
        const message = String(err?.message || "Unknown network error").replaceAll(GEMINI_KEY, "[redacted]");
        console.error(`[AI] Gemini connection failed | model=${currentModel} | attempt=${attempt}/${maxAttempts} | ${message}`);
        const timedOut = err?.name === "TimeoutError" || err?.name === "AbortError";
        lastStatus = timedOut ? 504 : 502;
        lastResponseBody = { error: { message: timedOut ? "Gemini took too long to answer. Try fewer questions or a smaller page range." : "Could not reach Gemini. Check the server logs for the [AI] error details." } };
        // a timeout would only repeat the same long wait, so move on instead of retrying
        if (timedOut) break;
        const backoff = 2000 * attempt + Math.floor(Math.random() * 600);
        if (attempt < maxAttempts && remaining() > backoff + 6000) {
          await wait(backoff);
          continue;
        }
        break;
      }
    }
  }

  return res.status(lastStatus).json(lastResponseBody);
}
