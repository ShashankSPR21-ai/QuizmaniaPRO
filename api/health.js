import { route } from "./_lib/http.js";

export default route("GET", (_req, res) => res.json({ ok: true }));
