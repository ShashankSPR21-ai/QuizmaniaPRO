import React, { useEffect, useRef, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import {
  GraduationCap, Presentation, Mail, Lock, ShieldCheck,
  LogIn, Eye, EyeOff, FileText, Brain, Bot, Loader2, AlertCircle, CheckCircle2, MailCheck, KeyRound,
} from "lucide-react";
import {
  signInWithPopup, signInWithEmailAndPassword, linkWithCredential, reauthenticateWithPopup,
  EmailAuthProvider, onAuthStateChanged, sendPasswordResetEmail, sendEmailVerification, signOut,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, googleProvider, db } from "../firebase/config";
import styles from "./AuthRoleGate.module.css";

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

  // Sign-up progress: "start" -> "waiting" (Firebase verification email sent) -> "password"
  const [signupStep, setSignupStep] = useState("start");
  const [pendingUser, setPendingUser] = useState(null);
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

  const verifyAndLoadProfile = async (firebaseUser, requestedRole) => {
    const userRef = doc(db, "users", firebaseUser.uid);
    const snap = await getDoc(userRef);

    if (snap.exists()) {
      const saved = snap.data();
      if (saved.status === "disabled") {
        await signOut(auth);
        throw new Error("This account has been disabled by the administrator. Please contact Quizmania support.");
      }
      clearPending();
      onSelectUser({
        uid: firebaseUser.uid,
        name: saved.name || firebaseUser.displayName || "Quizmania User",
        email: firebaseUser.email,
        role: saved.role,
        emailVerified: Boolean(firebaseUser.emailVerified),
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
      emailVerified: Boolean(firebaseUser.emailVerified),
      createdAt: new Date().toISOString(),
    };
    if (requestedRole === "lecturer") {
      const settings = await getDoc(doc(db, "settings", "platform"));
      if (!settings.data()?.autoApproveLecturers) {
        await setDoc(doc(db, "lecturer_requests", firebaseUser.uid), {
          uid: firebaseUser.uid,
          name: profile.name,
          email: profile.email,
          status: "pending",
          createdAt: new Date().toISOString(),
        });
        clearPending();
        await signOut(auth);
        setSignupStep("start");
        setPendingUser(null);
        setAuthMode("login");
        setPassword("");
        setConfirmPw("");
        setInfoMsg("Your lecturer application has been submitted. An administrator must approve it before you can sign in with lecturer access.");
        return;
      }
      profile.status = "active";
      profile.approvedAt = new Date().toISOString();
    } else {
      profile.status = "active";
    }
    await setDoc(userRef, profile);
    clearPending();
    onSelectUser(profile);
    goNext();
  };

  const hasPasswordLinked = (u) => Boolean(u?.providerData?.some((p) => p.providerId === "password"));

  const sendFirebaseVerification = async (u, chosenRole) => {
    const target = u || auth.currentUser;
    if (!target) throw new Error("Sign in with Google first before sending a confirmation email.");
    if (!target.email) throw new Error("Your Google account has no email address.");

    await target.reload();
    const freshUser = auth.currentUser || target;
    if (freshUser.emailVerified) {
      return { alreadyVerified: true, user: freshUser };
    }

    const actionCodeSettings = {
      url: `${window.location.origin}/confirm-email`,
      handleCodeInApp: false,
    };

    await sendEmailVerification(freshUser, actionCodeSettings);
    setCooldown(RESEND_SECONDS);
    setInfoMsg(`Firebase verification email sent to ${freshUser.email}. Open it and click the link, then return here.`);

    try {
      await setDoc(
        doc(db, "email_confirmations", freshUser.uid),
        {
          uid: freshUser.uid,
          email: freshUser.email.toLowerCase(),
          role: chosenRole || role,
          provider: "firebase_auth",
          confirmed: false,
          sentAt: Date.now(),
        },
        { merge: true }
      );
    } catch {
      // Non-blocking: Firebase Auth itself is the source of truth for emailVerified
    }

    return { alreadyVerified: false, user: freshUser };
  };

  const checkFirebaseVerified = async (u, chosenRole) => {
    const target = u || auth.currentUser;
    if (!target) return false;
    await target.reload();
    const freshUser = auth.currentUser || target;
    const isVerified = Boolean(freshUser.emailVerified);
    setPendingUser(freshUser);

    if (isVerified && freshUser.email) {
      try {
        await setDoc(
          doc(db, "email_confirmations", freshUser.uid),
          {
            uid: freshUser.uid,
            email: freshUser.email.toLowerCase(),
            role: chosenRole || role,
            provider: "firebase_auth",
            confirmed: true,
            confirmedAt: Date.now(),
          },
          { merge: true }
        );
      } catch {
        // Non-blocking
      }
    }
    return isVerified;
  };

  const advanceSignup = async (u, { chosenRole, sendIfMissing = false } = {}) => {
    if (!u) return;
    const activeRole = chosenRole || role;
    setRole(activeRole);
    setPendingUser(u);
    setAuthMode("register");
    setEmail(u.email || "");

    const profile = await getDoc(doc(db, "users", u.uid));
    if (profile.exists()) {
      await verifyAndLoadProfile(u, null);
      return;
    }

    const verified = await checkFirebaseVerified(u, activeRole);
    const current = auth.currentUser || u;
    setPendingUser(current);

    if (verified) {
      if (hasPasswordLinked(current)) {
        await verifyAndLoadProfile(current, activeRole);
        return;
      }
      setSignupStep("password");
      return;
    }

    setSignupStep("waiting");
    if (sendIfMissing) {
      const res = await sendFirebaseVerification(current, activeRole);
      if (res.alreadyVerified) {
        await advanceSignup(res.user || current, { chosenRole: activeRole, sendIfMissing: false });
      }
    }
  };

  // Resume sign-up flow after reload or returning from the verification link
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (!u || !hasPending() || busy.current) return;
      busy.current = true;
      advanceSignup(u, { sendIfMissing: false })
        .catch((err) => setError(friendlyError(err)))
        .finally(() => { busy.current = false; });
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll Firebase user.reload() while waiting for the user to click the email link
  useEffect(() => {
    if (signupStep !== "waiting" || !pendingUser) return undefined;
    const id = setInterval(async () => {
      if (busy.current) return;
      try {
        const target = auth.currentUser || pendingUser;
        await target.reload();
        if (auth.currentUser?.emailVerified) {
          busy.current = true;
          try {
            await advanceSignup(auth.currentUser, { sendIfMissing: false });
          } finally {
            busy.current = false;
          }
        }
      } catch {
        // Retry on next interval
      }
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
    busy.current = true;
    try {
      const target = auth.currentUser || pendingUser;
      if (!target) {
        setError("Session expired. Please start Google sign-up again.");
        return;
      }
      const verified = await checkFirebaseVerified(target, role);
      if (verified) {
        await advanceSignup(auth.currentUser || target, { sendIfMissing: false });
      } else {
        setError("Not confirmed yet. Click the verification link sent by Firebase (check Spam/Junk too), then try again.");
      }
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  const handleResend = async () => {
    resetMessages();
    setLoading(true);
    busy.current = true;
    try {
      const target = auth.currentUser || pendingUser;
      const res = await sendFirebaseVerification(target, role);
      if (res.alreadyVerified) {
        await advanceSignup(res.user || target, { sendIfMissing: false });
      }
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  const cancelSignup = async () => {
    clearPending();
    setSignupStep("start");
    setPendingUser(null);
    setPassword("");
    setConfirmPw("");
    resetMessages();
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
      if (!u) throw new Error("No signed-in user found. Please restart sign-up.");
      await u.reload();
      const current = auth.currentUser || u;
      if (!current.emailVerified) {
        setSignupStep("waiting");
        setError("Please verify your email address using the Firebase link before creating a password.");
        return;
      }
      const credential = EmailAuthProvider.credential(current.email, password);
      try {
        await linkWithCredential(current, credential);
      } catch (err) {
        if (err?.code === "auth/provider-already-linked") {
          // Password provider already linked
        } else if (err?.code === "auth/requires-recent-login") {
          await reauthenticateWithPopup(current, googleProvider);
          await linkWithCredential(auth.currentUser || current, credential);
        } else {
          throw err;
        }
      }
      await verifyAndLoadProfile(auth.currentUser || current, role);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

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
              Sign up with your Google account. Firebase emails you a verification link, and then you create a password. After that you sign in with just your email and password.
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
              <span>Firebase sent a verification link to <b>{pendingUser?.email}</b>. Click it, and this page moves on automatically.</span>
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