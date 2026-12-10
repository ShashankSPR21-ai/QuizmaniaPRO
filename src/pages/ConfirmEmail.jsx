import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { Loader2, MailCheck, AlertCircle, RefreshCw } from "lucide-react";
import { auth } from "../firebase/config";
import {
  refreshAndCheckEmailVerified,
  sendFirebaseVerificationEmail,
} from "../firebase/emailVerification";

export default function ConfirmEmail() {
  const navigate = useNavigate();
  const [state, setState] = useState({ status: "working", email: "", message: "" });
  const [resending, setResending] = useState(false);

  async function verifyCurrentUser(currentUser) {
    if (!currentUser) {
      setState({
        status: "error",
        email: "",
        message: "No active session found. Return to sign-up and verify your account.",
      });
      return;
    }

    try {
      const verified = await refreshAndCheckEmailVerified(currentUser);
      if (verified) {
        setState({
          status: "done",
          email: currentUser.email || "",
          message: "",
        });
      } else {
        setState({
          status: "unverified",
          email: currentUser.email || "",
          message: "Your email is not verified yet. Click the verification link sent by Firebase, then check again.",
        });
      }
    } catch {
      setState({
        status: "error",
        email: currentUser.email || "",
        message: "Could not refresh your Firebase sign-in status. Try again.",
      });
    }
  }

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      await verifyCurrentUser(user);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  async function handleResend() {
    setResending(true);
    try {
      await sendFirebaseVerificationEmail(auth.currentUser);
      setState((prev) => ({
        ...prev,
        status: "unverified",
        message: `A new Firebase verification email was sent to ${auth.currentUser?.email || "your inbox"}.`,
      }));
    } catch (err) {
      setState((prev) => ({
        ...prev,
        status: "error",
        message: err?.message || "Could not resend Firebase verification email.",
      }));
    } finally {
      setResending(false);
    }
  }

  return (
    <section className="container" style={{ display: "grid", placeItems: "center", minHeight: "60vh" }}>
      <div style={{ maxWidth: 440, textAlign: "center", display: "grid", gap: "1rem", justifyItems: "center" }}>
        {state.status === "working" && (
          <>
            <Loader2 size={32} className="spin" />
            <h2>Checking email verification…</h2>
          </>
        )}

        {state.status === "done" && (
          <>
            <MailCheck size={36} color="var(--brand-accent)" />
            <h2>Email confirmed</h2>
            <p>
              {state.email} is verified via Firebase. Continue to create your password.
            </p>
            <button
              type="button"
              className="primaryBtn"
              onClick={() => navigate("/login?mode=register", { replace: true })}
            >
              Continue to create password
            </button>
          </>
        )}

        {state.status === "unverified" && (
          <>
            <AlertCircle size={36} color="var(--brand-accent)" />
            <h2>Waiting for email confirmation</h2>
            <p>{state.message}</p>
            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
              <button
                type="button"
                className="primaryBtn"
                onClick={() => verifyCurrentUser(auth.currentUser)}
              >
                I&apos;ve confirmed my email
              </button>
              <button
                type="button"
                className="secondaryBtn"
                disabled={resending}
                onClick={handleResend}
              >
                <RefreshCw size={16} /> {resending ? "Sending…" : "Resend email"}
              </button>
            </div>
          </>
        )}

        {state.status === "error" && (
          <>
            <AlertCircle size={36} color="var(--danger, #b42318)" />
            <h2>Verification issue</h2>
            <p>{state.message}</p>
            <button
              type="button"
              className="secondaryBtn"
              onClick={() => navigate("/login?mode=register", { replace: true })}
            >
              Back to Create Account
            </button>
          </>
        )}
      </div>
    </section>
  );
}