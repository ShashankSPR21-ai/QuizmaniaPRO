import { route, rateLimited } from "./_lib/http.js";
import { sendConfirmation } from "./_lib/confirm.js";

export default route("POST", async (req, res) => {
  if (rateLimited(req, res, "send-confirmation", 10, 10 * 60 * 1000)) return;
  await sendConfirmation(req, res);
});
