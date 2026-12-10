import React, { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Loader2, MailCheck, AlertCircle } from "lucide-react";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/$/, "");

// Opened from the link in the confirmation email. It only tells the server "this link was clicked";
// the sign-up itself continues on the Create Account page (in this browser or the one that started it).
export default function ConfirmEmail() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: "working", message: "" });

  useEffect(() => {
    const token = params.get("token");
    if (!token) { setState({ status: "error", message: "This confirmation link is incomplete." }); return undefined; }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/confirm-email`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok || !data.success) setState({ status: "error", message: data.error || "Could not confirm your email." });
        else setState({ status: "done", message: data.email });
      } catch {
        if (!cancelled) setState({ status: "error", message: "Cannot reach the server. Check your connection and open the link again." });
      }
    })();
    return () => { cancelled = true; };
  }, [params]);

  return (
    <section className="container" style={{ display: "grid", placeItems: "center", minHeight: "60vh" }}>
      <div style={{ maxWidth: 440, textAlign: "center", display: "grid", gap: "1rem", justifyItems: "center" }}>
        {state.status === "working" && (<><Loader2 size={32} className="spin" /><h2>Confirming your email…</h2></>)}
        {state.status === "done" && (
          <>
            <MailCheck size={36} color="var(--brand-accent)" />
            <h2>Email confirmed</h2>
            <p>{state.message} is confirmed. Go back to the Quizmania sign-up page to create your password — if it is still open in another tab, it continues on its own.</p>
            <button type="button" className="primaryBtn" onClick={() => navigate("/login?mode=register", { replace: true })}>Continue to create password</button>
          </>
        )}
        {state.status === "error" && (
          <>
            <AlertCircle size={36} color="var(--danger, #b42318)" />
            <h2>Link problem</h2>
            <p>{state.message}</p>
            <button type="button" className="secondaryBtn" onClick={() => navigate("/login?mode=register", { replace: true })}>Back to Create Account</button>
          </>
        )}
      </div>
    </section>
  );
}
