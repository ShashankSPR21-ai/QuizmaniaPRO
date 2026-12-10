// LOCAL DEVELOPMENT ONLY. On Vercel the same handlers run as serverless functions from /api (no server needed).
// `npm run dev:all` starts Vite (:5173) and this wrapper (:5000); Vite proxies /api to it (see vite.config.js).
import "dotenv/config";
import express from "express";
import sendConfirmation from "../api/send-confirmation.js";
import confirmEmail from "../api/confirm-email.js";
import ai from "../api/ai.js";
import health from "../api/health.js";

const PORT = Number(process.env.PORT) || 5000;

const app = express();
app.disable("x-powered-by");
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || 1);
app.use(express.json({ limit: "8mb" }));

app.all("/api/send-confirmation", sendConfirmation);
app.all("/api/confirm-email", confirmEmail);
app.all("/api/ai", ai);
app.all("/api/health", health);

// Always answer with JSON, even for malformed request bodies or unhandled errors.
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  const status = err?.status || err?.statusCode || 500;
  if (status >= 500) console.error("Unhandled error:", err?.message || err);
  res.status(status).json({
    success: false,
    error: status === 413 ? "Request too large." : status < 500 ? "Bad request." : "Server error.",
  });
});

app.listen(PORT, () => console.log(`Quizmania local API running on http://localhost:${PORT}`));