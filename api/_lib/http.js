// Shared HTTP helpers for every /api function. Works on Vercel (Node runtime) and inside the local Express server.
// Files and folders starting with "_" inside /api are NOT deployed as routes by Vercel, so this is safe here.

const DEFAULT_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173";

const allowedOrigins = () =>
  (process.env.CLIENT_ORIGIN || DEFAULT_ORIGINS).split(",").map((s) => s.trim()).filter(Boolean);

let regexSource = null;
let regexCache = null;
function allowedRegex() {
  const src = process.env.ALLOW_ORIGIN_REGEX || "";
  if (src !== regexSource) {
    regexSource = src;
    regexCache = src ? new RegExp(src) : null;
  }
  return regexCache;
}

function isSameOrigin(req, origin) {
  try {
    return new URL(origin).host === String(req.headers.host || "");
  } catch {
    return false;
  }
}

export function originAllowed(req, origin) {
  return isSameOrigin(req, origin) || allowedOrigins().includes(origin) || Boolean(allowedRegex()?.test(origin));
}

/** Security headers + CORS. Returns true when the request was fully answered (CORS preflight). */
export function applyCommon(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cache-Control", "no-store");

  const origin = req.headers.origin;
  const allowed = Boolean(origin) && originAllowed(req, origin);
  if (origin && !allowed) console.warn(`[CORS] blocked origin: ${origin}. Add it to CLIENT_ORIGIN.`);
  if (allowed) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  if (req.method === "OPTIONS") {
    if (allowed) {
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
      res.setHeader("Access-Control-Max-Age", "600");
    }
    res.status(204).end();
    return true;
  }
  return false;
}

/** Wraps a handler: common headers/CORS, method check, and JSON errors for anything that throws. */
export function route(method, fn) {
  return async function handler(req, res) {
    try {
      if (applyCommon(req, res)) return;
      if (req.method !== method) {
        res.setHeader("Allow", `${method}, OPTIONS`);
        return res.status(405).json({ success: false, error: "Method not allowed." });
      }
      await fn(req, res);
    } catch (err) {
      const status = err?.status || err?.statusCode || 500;
      if (status >= 500) console.error("Unhandled error:", err?.message);
      if (res.headersSent) return;
      const fallback = status === 413 ? "Request too large." : status < 500 ? "Bad request." : "Server error.";
      res.status(status).json({ success: false, error: err?.userMessage || fallback });
    }
  };
}

export function getIp(req) {
  const fwd = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return fwd || req.socket?.remoteAddress || "unknown";
}

// Best-effort limiter. Serverless instances do not share memory, so this only slows down abuse that hits
// one warm instance. The per-user email cooldown lives in Firestore.
const hits = new Map();
export function rateLimited(req, res, name, limit, windowMs) {
  const now = Date.now();
  if (hits.size > 5000) {
    for (const [k, list] of hits) if (!list.some((t) => now - t < windowMs)) hits.delete(k);
  }
  const key = `${name}:${getIp(req)}`;
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    res.status(429).json({ success: false, error: "Too many requests. Try again shortly." });
    return true;
  }
  list.push(now);
  hits.set(key, list);
  return false;
}
