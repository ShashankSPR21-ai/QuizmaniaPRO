import { route, rateLimited } from "./_lib/http.js";
import { requireSignedIn, handleAi } from "./_lib/ai.js";

export default route("POST", async (req, res) => {
  if (!(await requireSignedIn(req, res))) return;
  if (rateLimited(req, res, "ai", 40, 60 * 1000)) return;
  await handleAi(req, res);
});
