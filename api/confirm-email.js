import { route, rateLimited } from "./_lib/http.js";
import { confirmEmail } from "./_lib/confirm.js";

export default route("POST", async (req, res) => {
  if (rateLimited(req, res, "confirm-email", 30, 10 * 60 * 1000)) return;
  await confirmEmail(req, res);
});
