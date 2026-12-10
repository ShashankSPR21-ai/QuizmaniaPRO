import React, { useState, useEffect, useCallback } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  where,
} from "firebase/firestore";
import { Routes, Route, Navigate, Link, useSearchParams } from "react-router-dom";
import { Loader2, Compass } from "lucide-react";
import { auth, db } from "./firebase/config";
import Navbar from "./components/Navbar";
import AuthRoleGate from "./components/AuthRoleGate";
import ConfirmEmail from "./pages/ConfirmEmail";
import StudentDashboard from "./components/StudentDashboard";
import LecturerDashboard from "./components/LecturerDashboard";
import Landing from "./pages/Landing";
import StudentHome from "./pages/student/StudentHome";
import { AdminPortal, MistakeNotebook, QuestionBank, LecturerLeaderboard, StudentLeaderboard, StudentPerformance, StudyPlanner } from "./pages/FeaturePages";
import FindQuiz from "./pages/student/FindQuiz";
import TakeQuiz from "./pages/student/TakeQuiz";
import PracticeBuilder from "./pages/student/PracticeBuilder";
import Flashcards from "./pages/student/Flashcards";
import Results from "./pages/student/Results";
import AiTutor from "./pages/student/AiTutor";
import LecturerHome from "./pages/lecturer/LecturerHome";
import CreateQuiz from "./pages/lecturer/CreateQuiz";
import Questions from "./pages/lecturer/Questions";
import PublishRules from "./pages/lecturer/PublishRules";
import Analytics from "./pages/lecturer/Analytics";
import StudentResults from "./pages/lecturer/StudentResults";
import AiAssistantDrawer from "./components/AiAssistantDrawer";
import Feedback from "./pages/Feedback";
import Messages from "./pages/Messages";
import { useToast } from "./components/ui/Toast";

const normalizeDeckTitle = (title, fallback = "Quiz Assessment") =>
  String(title || "").trim() || fallback;

const sanitizeDeck = (deck, fallbackTitle) =>
  deck ? { ...deck, title: normalizeDeckTitle(deck.title, fallbackTitle) } : deck;

function JoinQuizRedirect({ user }) {
  const [params] = useSearchParams();
  const code = params.get("code") || "";
  const destination = `/student/find${code ? `?code=${encodeURIComponent(code)}` : ""}`;
  return <Navigate to={user ? destination : `/login?next=${encodeURIComponent(destination)}`} replace />;
}

const SAMPLE_DECK = {
  id: "sample-deck-1",
  title: "OSI Model & Packet Switching",
  published: true,
  classCode: "QM-2026",
  joinCode: "QM-2026",
  accessPassword: "",
  rules: {
    timeLimitMins: 15,
    passingScore: 60,
    deadlineAt: "",
    shuffleQuestions: false,
    allowMultipleAttempts: true,
    showAnswersAfterSubmit: true,
    disableAi: false,
    preventPeerHelp: false,
  },
  questions: [
    {
      id: "q1",
      type: "mcq",
      bloomLevel: "Understand",
      topic: "OSI Transport Layer",
      question:
        "Which transport protocol guarantees ordered, reliable delivery using a three-way handshake?",
      options: ["TCP", "UDP", "ICMP", "ARP"],
      correctAnswer: "TCP",
      explanation:
        "TCP establishes a connection via SYN, SYN-ACK, ACK and retransmits lost packets.",
      sourceCitation: "Page 2",
      flashcardFront: "Why does TCP use a 3-way handshake?",
      flashcardBack:
        "To synchronize sequence numbers and guarantee reliable, ordered delivery before data transfer.",
    },
    {
      id: "q2",
      type: "mcq",
      bloomLevel: "Apply",
      topic: "Subnetting",
      question: "How many usable host IP addresses are available in a /26 IPv4 subnet?",
      options: ["62", "64", "30", "126"],
      correctAnswer: "62",
      explanation: "A /26 mask leaves 6 host bits: 2^6 - 2 = 62 usable host addresses.",
      sourceCitation: "Page 4",
      flashcardFront: "Usable hosts formula in IPv4 subnetting",
      flashcardBack: "2^(host bits) - 2 (subtracting network and broadcast addresses).",
    },
  ],
};

export default function App() {
  const { notify } = useToast();
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("qm_theme") || "light"; } catch { return "light"; }
  });
  const [dyslexiaMode, setDyslexiaMode] = useState(() => {
    try { return localStorage.getItem("qm_dyslexia") === "1"; } catch { return false; }
  });
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [remoteDecks, setRemoteDecks] = useState([]);
  const [localDecks, setLocalDecks] = useState([]); // practice decks + unsaved local drafts
  const [activeDeck, setActiveDeck] = useState(SAMPLE_DECK);
  const [submissions, setSubmissions] = useState([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiContext, setAiContext] = useState(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try { localStorage.setItem("qm_theme", theme); } catch { /* ignore */ }
  }, [theme]);

  useEffect(() => {
    document.body.classList.toggle("dyslexia-mode", dyslexiaMode);
    try { localStorage.setItem("qm_dyslexia", dyslexiaMode ? "1" : "0"); } catch { /* ignore */ }
  }, [dyslexiaMode]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setAuthLoading(false);
        return;
      }
      try {
        let snap = await getDoc(doc(db, "users", firebaseUser.uid));
        // FIX: right after sign-up this listener fires BEFORE the sign-up form has written the profile,
        // which used to turn new lecturers into students. Give the profile a moment to appear.
        for (let i = 0; i < 5 && !snap.exists(); i++) {
          await new Promise((r) => setTimeout(r, 500));
          snap = await getDoc(doc(db, "users", firebaseUser.uid));
        }
        if (!snap.exists()) {
          // A sign-up form is still creating this profile / approval request: it will handle sign-out itself.
          // (set by the Google sign-up flow; expires after 24h so an abandoned sign-up cannot linger forever)
          try {
            const started = Number(localStorage.getItem("qm_signup_pending"));
            if (started && Date.now() - started < 24 * 60 * 60 * 1000) return;
            if (started) localStorage.removeItem("qm_signup_pending");
          } catch { /* ignore */ }
          await signOut(auth);
          setUser(null);
          notify("This account is awaiting approval or has no active profile. Please contact the administrator.", "warning");
          return;
        }
        const saved = snap.data();
        if (saved.status === "disabled") {
          await signOut(auth);
          setUser(null);
          notify("This account has been disabled by the administrator. Please contact Quizmania support.", "warning");
          return;
        }
        setUser({
          uid: firebaseUser.uid,
          name: saved.name || firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "Quizmania User",
          email: firebaseUser.email,
          role: saved.role || "student",
          emailVerified: true,
        });
      } catch (err) {
        await signOut(auth).catch(() => {});
        console.error("Failed to restore user profile:", err);
        notify("Could not load your profile. Check your connection and Firestore rules.", "error");
        setUser(null);
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // FIX: listeners used to start before login and read the WHOLE collections (every student could
  // download everyone's results). They now start after login and only ask for what the role may see.
  useEffect(() => {
    if (!user) {
      setRemoteDecks([]);
      setSubmissions([]);
      return undefined;
    }
    const isLecturer = user.role === "lecturer";

    const decksQuery = isLecturer
      ? query(collection(db, "decks"), where("ownerUid", "==", user.uid))
      : query(collection(db, "decks"), where("published", "==", true));
    const resultsQuery = isLecturer
      ? query(collection(db, "quiz_results"), where("lecturerUid", "==", user.uid))
      : query(collection(db, "quiz_results"), where("studentUid", "==", user.uid));

    const unsubDecks = onSnapshot(
      decksQuery,
      (snapshot) => setRemoteDecks(snapshot.docs.map((d) => sanitizeDeck({ id: d.id, ...d.data() }))),
      (err) => {
        console.warn("Decks listener error:", err.message);
        notify("Could not load quizzes from Firestore. Did you publish firestore.rules?", "warning");
      }
    );
    const unsubResults = onSnapshot(
      resultsQuery,
      (snapshot) =>
        setSubmissions(
          snapshot.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (b.submittedAt || "").localeCompare(a.submittedAt || ""))
        ),
      (err) => console.warn("Results listener error:", err.message)
    );
    return () => {
      unsubDecks();
      unsubResults();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, user?.role]);

  const decks = [
    ...localDecks.filter((d) => !remoteDecks.some((r) => r.id === d.id)),
    ...remoteDecks,
    ...(remoteDecks.some((r) => r.id === SAMPLE_DECK.id) ? [] : [SAMPLE_DECK]),
  ];

  // keep the active deck fresh when Firestore updates it
  useEffect(() => {
    setActiveDeck((prev) => {
      if (!prev) return decks[0] || null;
      return decks.find((d) => d.id === prev.id) || prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteDecks, localDecks]);

  // Practice decks are kept on this device (per account) so they survive a refresh.
  useEffect(() => {
    if (!user?.uid) { setLocalDecks([]); return; }
    try {
      const saved = JSON.parse(localStorage.getItem(`qm_practice_${user.uid}`) || "[]");
      setLocalDecks(Array.isArray(saved) ? saved : []);
    } catch { setLocalDecks([]); }
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid) return;
    try {
      const practice = localDecks.filter((d) => d.isPracticeOnly).slice(0, 20);
      localStorage.setItem(`qm_practice_${user.uid}`, JSON.stringify(practice));
    } catch { /* storage full or blocked */ }
  }, [localDecks, user?.uid]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } finally {
      setUser(null);
      setLocalDecks([]);
      setAiOpen(false);
    }
  };

  const handleDeckCreated = useCallback(
    async (newDeck) => {
      if (!newDeck) return;
      const deckId = newDeck.id || `deck-${Date.now()}`;
      const isPractice = Boolean(newDeck.isPracticeOnly);
      const normalized = sanitizeDeck(
        {
          ...newDeck,
          id: deckId,
          ...(isPractice || !user ? {} : { ownerUid: user.uid, ownerName: user.name }),
        },
        isPractice ? "Practice Quiz" : "Quiz Assessment"
      );

      setLocalDecks((prev) => [normalized, ...prev.filter((d) => d.id !== deckId)]);
      setActiveDeck(normalized);

      // Practice decks stay on this device. Lecturer decks (drafts too) are now saved, so
      // refreshing the page no longer wipes an unpublished quiz.
      if (!isPractice && user?.role === "lecturer") {
        try {
          await setDoc(doc(db, "decks", deckId), JSON.parse(JSON.stringify(normalized)), { merge: true });
          setLocalDecks((prev) => prev.filter((d) => d.id !== deckId));
          if (normalized.published) notify(`Quiz published with code ${normalized.joinCode}`, "success");
        } catch (err) {
          console.warn("Could not persist deck:", err.message);
          notify("Saved locally only — could not write to Firestore (check rules).", "warning");
        }
      }
    },
    [user, notify]
  );

  const handleDeleteDeck = useCallback(
    async (deckId) => {
      setLocalDecks((prev) => prev.filter((d) => d.id !== deckId));
      setActiveDeck((prev) => (prev?.id === deckId ? null : prev));
      try {
        await deleteDoc(doc(db, "decks", deckId));
        notify("Quiz deleted.", "success");
      } catch (err) {
        notify(`Could not delete: ${err.message}`, "error");
      }
    },
    [notify]
  );

  const handleQuizSubmitted = useCallback(
    async (resultRecord) => {
      if (!resultRecord || resultRecord.isPractice || !user) return;
      const resultId = resultRecord.id || `res-${user.uid}-${Date.now()}`;
      const record = {
        ...resultRecord,
        id: resultId,
        studentUid: user.uid,
        deckTitle: normalizeDeckTitle(resultRecord.deckTitle),
        submittedAt: resultRecord.submittedAt || new Date().toISOString(),
      };
      try {
        const deckRef = doc(db, "decks", record.deckId);
        const counterId = `${record.deckId}_${user.uid}`;
        const counterRef = doc(db, "quiz_attempts", counterId);
        const resultRef = doc(db, "quiz_results", resultId);
        // Read legacy submissions before the transaction so quizzes created before the counter
        // feature do not accidentally reset a student's attempt count. New concurrent attempts
        // are still serialized by the transaction's counter document.
        const legacyResults = await getDocs(query(collection(db, "quiz_results"), where("studentUid", "==", user.uid)));
        const legacyUsedForDeck = legacyResults.docs.filter((item) => item.data().deckId === record.deckId).length;
        // The built-in demo quiz is bundled locally rather than stored as a Firestore deck.
        // Keep its historical practice/demo behaviour; lecturer-created quizzes use the secure transaction below.
        if (record.deckId === SAMPLE_DECK.id) {
          const deckCheck = await getDoc(deckRef);
          if (!deckCheck.exists()) {
            const demoRecord = { ...record, attemptNumber: legacyUsedForDeck + 1, maxAttempts: 0 };
            await setDoc(resultRef, demoRecord);
            setSubmissions((prev) => (prev.some((i) => i.id === resultId) ? prev : [demoRecord, ...prev]));
            return demoRecord;
          }
        }
        const savedRecord = await runTransaction(db, async (transaction) => {
          const deckSnap = await transaction.get(deckRef);
          if (!deckSnap.exists() || deckSnap.data().published !== true) {
            throw new Error("This quiz is no longer published.");
          }
          const deckData = deckSnap.data();
          const rules = deckData.rules || {};
          const maxAttempts = rules.maxAttempts !== undefined
            ? Math.max(0, Math.floor(Number(rules.maxAttempts) || 0))
            : (rules.allowMultipleAttempts === false ? 1 : 0);
          const counterSnap = await transaction.get(counterRef);
          const used = counterSnap.exists()
            ? Number(counterSnap.data().attemptCount || 0)
            : legacyUsedForDeck;
          if (maxAttempts > 0 && used >= maxAttempts) {
            throw new Error(`Attempt limit reached. This quiz allows ${maxAttempts} attempt${maxAttempts === 1 ? "" : "s"}.`);
          }
          const attemptNumber = used + 1;
          const finalRecord = { ...record, attemptNumber, maxAttempts };
          transaction.set(counterRef, {
            deckId: record.deckId,
            studentUid: user.uid,
            attemptCount: attemptNumber,
            maxAttempts,
            lastResultId: resultId,
            updatedAt: new Date().toISOString(),
          });
          transaction.set(resultRef, finalRecord);
          return finalRecord;
        });
        setSubmissions((prev) => (prev.some((i) => i.id === resultId) ? prev : [savedRecord, ...prev]));
        return savedRecord;
      } catch (err) {
        console.warn("Could not save quiz result:", err.message);
        notify(err.message || "Your result could not be saved to the server. Tell your lecturer.", "error");
        return null;
      }
    },
    [user, notify]
  );

  const isAiBlockedForActiveQuiz =
    user?.role === "student" &&
    activeDeck?.published &&
    !activeDeck?.isPracticeOnly &&
    Boolean(activeDeck?.rules?.disableAi);

  const handleOpenNavbarAi = () => {
    if (isAiBlockedForActiveQuiz) {
      notify("Your lecturer has disabled the AI assistant for this quiz.", "info");
      return;
    }
    setAiPrompt("");
    setAiContext(
      activeDeck
        ? {
            deckTitle: normalizeDeckTitle(activeDeck.title),
            summary: activeDeck.summary || [],
            // students must never be sent answers for a live graded quiz
            questions:
              user?.role === "student" && !activeDeck.isPracticeOnly
                ? []
                : (activeDeck.questions || []).map((q, index) => ({
                    questionNumber: index + 1,
                    topic: q.topic,
                    bloomLevel: q.bloomLevel,
                    question: q.question,
                    options: q.options,
                    correctAnswer: q.correctAnswer,
                    explanation: q.explanation,
                    sourceCitation: q.sourceCitation,
                  })),
          }
        : null
    );
    setAiOpen(true);
  };

  const homePath = user ? (user.role === "admin" ? "/admin" : user.role === "lecturer" ? "/lecturer" : "/student") : "/login";
  const shell = (node) => <main id="main" className="container appMain">{node}</main>;

  const studentPage = !user ? <Navigate to="/login" replace /> : user.role !== "student" ? <Navigate to={homePath} replace /> : shell(
    <StudentDashboard
      user={user}
      decks={decks}
      activeDeck={activeDeck}
      submissions={submissions}
      onSelectDeck={(d) => setActiveDeck(sanitizeDeck(d, "Quiz Assessment"))}
      onDeckCreated={handleDeckCreated}
      onQuizSubmitted={handleQuizSubmitted}
      onOpenAi={handleOpenNavbarAi}
      onAskTutor={(prompt, questionObj) => {
        if (isAiBlockedForActiveQuiz) return;
        setAiPrompt(prompt);
        setAiContext(questionObj);
        setAiOpen(true);
      }}
    />
  );

  const lecturerPage = !user ? <Navigate to="/login" replace /> : user.role !== "lecturer" ? <Navigate to={homePath} replace /> : shell(
    <LecturerDashboard
      user={user}
      decks={decks}
      activeDeck={activeDeck}
      submissions={submissions}
      onSelectDeck={(d) => setActiveDeck(sanitizeDeck(d, "Quiz Assessment"))}
      onDeckCreated={handleDeckCreated}
      onDeleteDeck={handleDeleteDeck}
    />
  );

  return (
    <div>
      <a href="#main" className="skipLink">Skip to content</a>
      <Navbar
        user={user}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
        dyslexiaMode={dyslexiaMode}
        onToggleDyslexia={() => setDyslexiaMode((d) => !d)}
        onOpenAi={handleOpenNavbarAi}
        onLogout={handleLogout}
      />

      {authLoading ? (
        <div className="spinnerPage">
          <Loader2 size={34} className="spin" color="var(--brand-primary)" />
          Restoring your Quizmania session...
        </div>
      ) : (
        <Routes>
          <Route path="/" element={user ? <Navigate to={homePath} replace /> : <Landing />} />
          <Route path="/join" element={<JoinQuizRedirect user={user} />} />
          <Route path="/confirm-email" element={<ConfirmEmail />} />
          <Route path="/login" element={user ? <Navigate to={homePath} replace /> : <AuthRoleGate onSelectUser={setUser} />} />

          <Route path="/student" element={studentPage}>
            <Route index element={<StudentHome />} />
            <Route path="find" element={<FindQuiz />} />
            <Route path="quiz" element={<TakeQuiz />} />
            <Route path="practice" element={<PracticeBuilder />} />
            <Route path="flashcards" element={<Flashcards />} />
            <Route path="results" element={<Results />} />
            <Route path="tutor" element={<AiTutor />} />
            <Route path="performance" element={<StudentPerformance />} />
            <Route path="mistakes" element={<MistakeNotebook />} />
            <Route path="planner" element={<StudyPlanner />} />
            <Route path="messages" element={<Messages />} />
            <Route path="leaderboard" element={<StudentLeaderboard />} />
            <Route path="*" element={<Navigate to="/student" replace />} />
          </Route>

          <Route path="/lecturer" element={lecturerPage}>
            <Route index element={<LecturerHome />} />
            <Route path="create" element={<CreateQuiz />} />
            <Route path="questions" element={<Questions />} />
            <Route path="publish" element={<PublishRules />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="results" element={<StudentResults />} />
            <Route path="question-bank" element={<QuestionBank />} />
            <Route path="messages" element={<Messages />} />
            <Route path="leaderboard" element={<LecturerLeaderboard />} />
            <Route path="*" element={<Navigate to="/lecturer" replace />} />
          </Route>

          <Route path="/feedback" element={!user ? <Navigate to="/login" replace /> : <Feedback user={user} />} />

          <Route path="/admin/*" element={!user ? <Navigate to="/login" replace /> : user.role !== "admin" ? <Navigate to={homePath} replace /> : <AdminPortal user={user} />} />

          <Route path="*" element={
            <div className="container notFound">
              <h1>404</h1>
              <p className="muted">That page wandered off. <Compass size={16} style={{ verticalAlign: "-3px" }} /></p>
              <Link to={user ? homePath : "/"} className="primaryBtn" style={{ textDecoration: "none" }}>Take me home</Link>
            </div>
          } />
        </Routes>
      )}

      <AiAssistantDrawer
        isOpen={aiOpen && !isAiBlockedForActiveQuiz}
        onClose={() => setAiOpen(false)}
        role={user?.role || "student"}
        initialPrompt={aiPrompt}
        contextData={aiContext}
      />
    </div>
  );
}
