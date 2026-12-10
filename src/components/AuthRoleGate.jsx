import React, { useEffect, useRef, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import {
  GraduationCap, Presentation, Mail, Lock, ShieldCheck,
  LogIn, Eye, EyeOff, FileText, Brain, Bot, Loader2, AlertCircle, CheckCircle2, MailCheck, KeyRound,
} from "lucide-react";
import {
  signInWithPopup, signInWithEmailAndPassword, linkWithCredential, reauthenticateWithPopup,
  EmailAuthProvider, onAuthStateChanged, sendPasswordResetEmail, signOut,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, googleProvider, db } from "../firebase/config";
import styles from "./AuthRoleGate.module.css";

// Blank = same origin: Vercel serves /api next to the site, and Vite proxies /api to the local server in development.
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/$/, "");
const RESEND_SECONDS = 30;
const MIN_PASSWORD = 8;
const POLL_MS = 4000;
const PENDING_KEY = "qm_signup_pending"; // shared with App.jsx so it does not sign a half-finished sign-up out

const FEATURES = [
  { icon: <ShieldCheck size={18} />, title: "Google Sign-Up, Verified Email", text: "Create your account with Google, confirm your email once, then sign in with email and password." },
  { icon: <FileText size={18} />, title: "Automatic PDF Extraction", text: "Reads multi-page PDFs with page-number citations and Bloom's Taxonomy tagging." },
  { icon: <Brain size={18} />, title: "SM-2 & Smart Cram", text: "Adaptive spaced repetition intervals that adjust automatically to your exam date." },
  { icon: <Bot size={18} />, title: "Socratic AI Tutor", text: "Explains mistakes step-by-step grounded strictly in your uploaded notes." },
];

function friendlyError(err) {
  const code = err?.code || "";
  const map = {
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/wrong-password": "Incorrect email or password.",
    "auth/user-not-found": "No account found with that email. Create one first.",
    "auth/email-already-in-use": "An account with this email already exists. Try signing in.",
    "auth/weak-password": "Password is too weak. Use at least 6 characters.",
    "auth/invalid-email": "That email address looks invalid.",
    "auth/too-many-requests": "Too many attempts. Wait a minute and try again.",
    "auth/popup-closed-by-user": "Google sign-in was cancelled.",
    "auth/cancelled-popup-request": "Google sign-in was cancelled.",
    "auth/popup-blocked": "Your browser blocked the Google pop-up. Allow pop-ups for this site and try again.",
    "auth/account-exists-with-different-credential": "An account with this email already exists. Sign in with your email and password instead.",
    "auth/credential-already-in-use": "That email already has a password account. Use Sign In.",
    "auth/requires-recent-login": "Please confirm it's you with Google again, then retry.",
    "auth/network-request-failed": "Network error. Check your connection.",
    "auth/unauthorized-domain": "This domain is not authorised in Firebase Auth (see FIREBASE_SETUP.md).",
    "auth/operation-not-allowed": "This sign-in method is not enabled in Firebase Authentication.",
    "permission-denied": "Firestore rejected the request. Publish firestore.rules (see FIREBASE_SETUP.md).",
  };
  return map[code] || String(err?.message || "Something went wrong").replace("Firebase:", "").trim();
}

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.5 17.7 9.5 24 9.5z"/>
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/>
    <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 010-9.4l-7.9-6.1a24 24 0 000 21.6l7.9-6.1z"/>
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/>
  </svg>
);

const setPending = () => { try { localStorage.setItem(PENDING_KEY, String(Date.now())); } catch { /* ignore */ } };
const clearPending = () => { try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ } };
const hasPending = () => { try { return Boolean(localStorage.getItem(PENDING_KEY)); } catch { return false; } };

const STEPS = ["Google", "Confirm email", "Create password"];

export default function AuthRoleGate({ onSelectUser }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [role, setRole] = useState(() => (params.get("role") === "lecturer" ? "lecturer" : "student"));
  const [authMode, setAuthMode] = useState(() => (params.get("mode") === "register" ? "register" : "login"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showPw, setShowPw] = useState(false);

  // Sign-up progress: "start" -> "waiting" (confirmation email sent) -> "password"
  const [signupStep, setSignupStep] = useState("start");
  const [pendingUser, setPendingUser] = useState(null); // the Google user mid-sign-up
  const [cooldown, setCooldown] = useState(0);

  const [error, setError] = useState("");
  const [infoMsg, setInfoMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const resetMessages = () => { setError(""); setInfoMsg(""); };
  const switchRole = (r) => { setRole(r); resetMessages(); };
  const switchMode = (m) => { setAuthMode(m); resetMessages(); };
  const goNext = () => {
    const next = params.get("next");
    if (next && next.startsWith("/") && !next.startsWith("//")) navigate(next, { replace: true });
  };

  // Role is only known when creating an account. On sign-in it comes from the saved profile.
  const verifyAndLoadProfile = async (firebaseUser, requestedRole) => {
    const userRef = doc(db, "users", firebaseUser.uid);
    const snap = await getDoc(userRef);

    if (snap.exists()) {
      const saved = snap.data();
      if (saved.status === "disabled") { await signOut(auth); throw new Error("This account has been disabled by the administrator. Please contact Quizmania support."); }
      clearPending();
      onSelectUser({
        uid: firebaseUser.uid,
        name: saved.name || firebaseUser.displayName || "Quizmania User",
        email: firebaseUser.email,
        role: saved.role,
        emailVerified: true,
      });
      goNext();
      return;
    }

    if (!requestedRole) {
      await signOut(auth);
      throw new Error("No account found. Choose Create Account first and pick Student or Lecturer.");
    }

    const profile = {
      uid: firebaseUser.uid,
      name: firebaseUser.displayName || (firebaseUser.email || "").split("@")[0],
      email: firebaseUser.email,
      role: requestedRole,
      emailVerified: true,
      createdAt: new Date().toISOString(),
    };
    if (requestedRole === "lecturer") {
      const settings = await getDoc(doc(db, "settings", "platform"));
      if (!settings.data()?.autoApproveLecturers) {
        await setDoc(doc(db, "lecturer_requests", firebaseUser.uid), {
          uid: firebaseUser.uid, name: profile.name, email: profile.email,
          status: "pending", createdAt: new Date().toISOString(),
        });
        clearPending();
        await signOut(auth);
        setSignupStep("start"); setPendingUser(null); setAuthMode("login"); setPassword(""); setConfirmPw("");
        setInfoMsg("Your lecturer application has been submitted. An administrator must approve it before you can sign in with lecturer access.");
        return;
      }
      profile.status = "active";
      profile.approvedAt = new Date().toISOString();
    } else profile.status = "active";
    await setDoc(userRef, profile);
    clearPending();
    onSelectUser(profile);
    goNext();
  };

  const confirmationRef = (uid) => doc(db, "email_confirmations", uid);
  const hasPasswordLinked = (u) => u.providerData.some((p) => p.providerId === "password");

  // Asks the server to email the confirmation link. The server verifies the Google sign-in itself.
  const sendConfirmationEmail = async (u, chosenRole) => {
    const idToken = await u.getIdToken();
    let response;
    try {
      response = await fetch(`${API_BASE}/api/send-confirmation`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ role: chosenRole }),
      });
    } catch {
      throw new Error("Cannot reach the server. Check your connection and try again (locally, run `npm run dev:all`).");
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.error || "Failed to send the confirmation email.");
    if (!data.alreadyConfirmed) {
      setCooldown(RESEND_SECONDS);
      setInfoMsg(`Confirmation email sent to ${u.email}. Open it and click the button, then come back here.`);
    }
    return data;
  };

  // Works out where a signed-in Google user is in the sign-up and moves to that step.
  // Safe to call repeatedly (initial sign-up, page reload, returning from the email link, polling).
  const advanceSignup = async (u, { chosenRole, sendIfMissing = false } = {}) => {
    setPendingUser(u);
    setAuthMode("register");
    setEmail(u.email || "");

    const profile = await getDoc(doc(db, "users", u.uid));
    if (profile.exists()) { await verifyAndLoadProfile(u, null); return; } // already has an account: just sign in

    const snap = await getDoc(confirmationRef(u.uid));
    const rec = snap.exists() ? snap.data() : null;
    const activeRole = rec?.role || chosenRole || role;
    if (rec?.role) setRole(rec.role);

    if (rec?.confirmed && rec.email === (u.email || "").toLowerCase()) {
      if (hasPasswordLinked(u)) { await verifyAndLoadProfile(u, activeRole); return; } // password done earlier, profile missing
      setSignupStep("password");
      return;
    }
    setSignupStep("waiting");
    if (!rec && sendIfMissing) {
      const data = await sendConfirmationEmail(u, activeRole);
      if (data.alreadyConfirmed) await advanceSignup(u, { chosenRole: activeRole });
    }
  };

  // Resume after a reload / coming back from the emailed link in the same browser.
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (!u || !hasPending() || busy.current) return;
      busy.current = true;
      advanceSignup(u).catch((err) => setError(friendlyError(err))).finally(() => { busy.current = false; });
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // While waiting for the email click, check for confirmation (also works if the link is opened on another tab).
  useEffect(() => {
    if (signupStep !== "waiting" || !pendingUser) return undefined;
    const id = setInterval(async () => {
      if (busy.current) return;
      try {
        const snap = await getDoc(confirmationRef(pendingUser.uid));
        if (snap.exists() && snap.data().confirmed) {
          busy.current = true;
          try { await advanceSignup(pendingUser); } finally { busy.current = false; }
        }
      } catch { /* try again on the next tick */ }
    }, POLL_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signupStep, pendingUser]);

  const handleGoogleSignup = async () => {
    resetMessages();
    setLoading(true);
    busy.current = true;
    setPending();
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await advanceSignup(cred.user, { chosenRole: role, sendIfMissing: true });
    } catch (err) {
      setError(friendlyError(err));
      if (!auth.currentUser) clearPending();
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  const handleCheckNow = async () => {
    resetMessages();
    setLoading(true);
    try {
      const snap = await getDoc(confirmationRef(pendingUser.uid));
      if (snap.exists() && snap.data().confirmed) await advanceSignup(pendingUser);
      else setError("Not confirmed yet. Click the button in the email we sent (check spam too).");
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    resetMessages();
    setLoading(true);
    try {
      const data = await sendConfirmationEmail(pendingUser, role);
      if (data.alreadyConfirmed) await advanceSignup(pendingUser);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const cancelSignup = async () => {
    clearPending();
    setSignupStep("start"); setPendingUser(null); setPassword(""); setConfirmPw(""); resetMessages();
    await signOut(auth).catch(() => {});
  };

  const handleCreatePassword = async (e) => {
    e.preventDefault();
    resetMessages();
    if (password.length < MIN_PASSWORD) return setError(`Use a password of at least ${MIN_PASSWORD} characters.`);
    if (password !== confirmPw) return setError("The two passwords do not match.");
    setLoading(true);
    busy.current = true;
    try {
      const u = auth.currentUser || pendingUser;
      const credential = EmailAuthProvider.credential(u.email, password);
      try {
        await linkWithCredential(u, credential);
      } catch (err) {
        if (err?.code === "auth/provider-already-linked") { /* password already set: carry on */ }
        else if (err?.code === "auth/requires-recent-login") {
          await reauthenticateWithPopup(u, googleProvider);
          await linkWithCredential(u, credential);
        } else throw err;
      }
      await verifyAndLoadProfile(auth.currentUser || u, role);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  // Sign in: email + password only (the password created at sign-up).
  const handleLogin = async (e) => {
    e.preventDefault();
    resetMessages();
    if (!email.trim() || !password) return setError("Enter your email and password.");
    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await verifyAndLoadProfile(cred.user, null);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    resetMessages();
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await verifyAndLoadProfile(cred.user, null);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    resetMessages();
    if (!email.trim()) return setError("Enter your email above first, then click “Forgot password?”.");
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfoMsg("Password reset email sent. Check your inbox (and spam folder).");
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  const Spinner = <Loader2 size={18} className="spin" />;
  const inSignupFlow = authMode === "register" && signupStep !== "start";
  const stepIndex = signupStep === "start" ? 0 : signupStep === "waiting" ? 1 : 2;

  const PasswordToggle = (
    <button type="button" className={styles.pwToggle} onClick={() => setShowPw((v) => !v)} aria-label={showPw ? "Hide password" : "Show password"}>
      {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  );

  return (
    <section className={`container ${styles.page}`}>
      <div className={styles.heroSide}>
        <h1 className={styles.title}>
          Turn any lecture PDF into <span className={styles.gradientText}>active mastery</span>
        </h1>
        <p className={styles.subtitle}>
          Upload lecture PDFs or handwritten notes to auto-generate Bloom-tagged quizzes, spaced-repetition flashcards, and live classroom analytics.
        </p>
        <div className={styles.highlights}>
          {FEATURES.map((f) => (
            <div key={f.title} className={styles.highlightBox}>
              <div className={styles.hlIcon}>{f.icon}</div>
              <strong>{f.title}</strong>
              <span>{f.text}</span>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.authCard}>
        {!inSignupFlow && (
          <div className={styles.modeTabs}>
            <button type="button" className={`${styles.modeLink} ${authMode === "login" ? styles.modeLinkActive : ""}`} onClick={() => switchMode("login")}>Sign In</button>
            <button type="button" className={`${styles.modeLink} ${authMode === "register" ? styles.modeLinkActive : ""}`} onClick={() => switchMode("register")}>
              Create Account
            </button>
          </div>
        )}

        {authMode === "register" && (
          <ol className={styles.steps} aria-label="Sign-up progress">
            {STEPS.map((label, i) => (
              <li key={label} className={`${styles.stepItem} ${i === stepIndex ? styles.stepActive : ""} ${i < stepIndex ? styles.stepDone : ""}`}>
                <span className={styles.stepNum}>{i < stepIndex ? "✓" : i + 1}</span>{label}
              </li>
            ))}
          </ol>
        )}

        {authMode === "register" && signupStep === "start" && (
          <div className={styles.roleSwitch}>
            <button type="button" className={`${styles.roleTab} ${role === "student" ? styles.roleTabActiveStudent : ""}`} onClick={() => switchRole("student")}>
              <GraduationCap size={18} /> Student
            </button>
            <button type="button" className={`${styles.roleTab} ${role === "lecturer" ? styles.roleTabActiveLecturer : ""}`} onClick={() => switchRole("lecturer")}>
              <Presentation size={18} /> Lecturer
            </button>
          </div>
        )}

        {error && <div className="alert error"><AlertCircle size={17} />{error}</div>}
        {infoMsg && <div className="alert success"><CheckCircle2 size={17} />{infoMsg}</div>}

        {authMode === "login" && (
          <>
            <form className={styles.formGrid} onSubmit={handleLogin}>
              <label className={styles.field}>
                Email
                <div className={styles.inputWrap}>
                  <Mail size={16} className={styles.inputIcon} />
                  <input type="email" className={styles.input} placeholder="name@college.edu" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                </div>
              </label>
              <label className={styles.field}>
                Password
                <div className={styles.inputWrap}>
                  <Lock size={16} className={styles.inputIcon} />
                  <input type={showPw ? "text" : "password"} className={styles.input} placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                  {PasswordToggle}
                </div>
              </label>
              <button type="button" className={styles.linkBtn} onClick={handleForgotPassword}>Forgot password?</button>
              <button type="submit" className="primaryBtn" disabled={loading}>
                {loading ? Spinner : <LogIn size={18} />}
                {loading ? "Signing In..." : "Sign In"}
              </button>
            </form>
            <div className={styles.divider}>or</div>
            <button type="button" className={`secondaryBtn ${styles.googleBtn}`} onClick={handleGoogleLogin} disabled={loading}>
              <GoogleIcon /> Sign in with Google
            </button>
          </>
        )}

        {authMode === "register" && signupStep === "start" && (
          <div className={styles.formGrid}>
            <p className={styles.helper}>
              Sign up with your Google account. We then email you a confirmation link, and you create a password. After that you sign in with just your email and password.
            </p>
            <button type="button" className={`secondaryBtn ${styles.googleBtn}`} onClick={handleGoogleSignup} disabled={loading}>
              {loading ? Spinner : <GoogleIcon />} Sign up with Google as {role === "student" ? "Student" : "Lecturer"}
            </button>
          </div>
        )}

        {authMode === "register" && signupStep === "waiting" && (
          <div className={styles.formGrid}>
            <div className={styles.waitBox}>
              <MailCheck size={28} />
              <strong>Check your inbox</strong>
              <span>We sent a confirmation link to <b>{pendingUser?.email}</b>. Click it, and this page moves on automatically.</span>
            </div>
            <button type="button" className="primaryBtn" disabled={loading} onClick={handleCheckNow}>
              {loading ? Spinner : <CheckCircle2 size={18} />} I've confirmed my email
            </button>
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <button type="button" className="secondaryBtn" style={{ flex: 1 }} disabled={loading || cooldown > 0} onClick={handleResend}>
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend email"}
              </button>
              <button type="button" className="secondaryBtn" style={{ flex: 1 }} onClick={cancelSignup}>Cancel</button>
            </div>
          </div>
        )}

        {authMode === "register" && signupStep === "password" && (
          <form className={styles.formGrid} onSubmit={handleCreatePassword}>
            <p className={styles.helper}><KeyRound size={14} style={{ verticalAlign: "-2px" }} /> Email confirmed. Create a password for <b>{pendingUser?.email || email}</b>. You will use it to sign in next time.</p>
            <label className={styles.field}>
              Email
              <div className={styles.inputWrap}>
                <Mail size={16} className={styles.inputIcon} />
                <input type="email" className={styles.input} value={pendingUser?.email || email} readOnly />
              </div>
            </label>
            <label className={styles.field}>
              Create password
              <div className={styles.inputWrap}>
                <Lock size={16} className={styles.inputIcon} />
                <input type={showPw ? "text" : "password"} className={styles.input} placeholder={`At least ${MIN_PASSWORD} characters`} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" autoFocus />
                {PasswordToggle}
              </div>
            </label>
            <label className={styles.field}>
              Confirm password
              <div className={styles.inputWrap}>
                <Lock size={16} className={styles.inputIcon} />
                <input type={showPw ? "text" : "password"} className={styles.input} placeholder="Type it again" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} autoComplete="new-password" />
              </div>
            </label>
            <button type="submit" className="primaryBtn" disabled={loading}>
              {loading ? Spinner : <ShieldCheck size={18} />}
              {loading ? "Creating account..." : `Create ${role === "student" ? "Student" : "Lecturer"} Account`}
            </button>
            <button type="button" className="secondaryBtn" onClick={cancelSignup}>Cancel</button>
          </form>
        )}
      </div>
    </section>
  );
}
