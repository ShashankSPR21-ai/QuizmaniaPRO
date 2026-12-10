import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Home, Search, BookOpenCheck, Layers, ClipboardList, Bot, ArrowRight, Timer, Activity, AlertTriangle, CalendarDays, Trophy, MessageSquare } from "lucide-react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../firebase/config";
import { useToast, useConfirm } from "./ui/Toast";
import SideNav from "./ui/SideNav";
import { useThreads } from "../utils/useThreads";
import { isPastDeadline, formatTimer, firstNameOf } from "../utils/quizHelpers";

function shuffleList(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const attemptKey = (deckId, sid) => `qm_attempt_${deckId || "default"}_${String(sid || "anon").trim().toLowerCase()}`;
const maxAttemptsFor = (rules = {}) => rules.maxAttempts !== undefined
  ? Math.max(0, Math.floor(Number(rules.maxAttempts) || 0))
  : (rules.allowMultipleAttempts === false ? 1 : 0);
const countStudentAttempts = (rows, deckId, uid, email) => (rows || []).filter((r) =>
  r.deckId === deckId && ((uid && r.studentUid === uid) || (email && String(r.studentId || "").toLowerCase() === String(email).toLowerCase()))
).length;

export default function StudentDashboard({ user, decks = [], submissions = [], onSelectDeck, onDeckCreated, onQuizSubmitted, onAskTutor, onOpenAi }) {
  const { threads, unread: unreadMessages } = useThreads(user);
  const { notify } = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();
  const displayName = user?.name || "Student";
  const [searchCode, setSearchCode] = useState("");
  const [foundDeck, setFoundDeck] = useState(null);
  const [enteredPassword, setEnteredPassword] = useState("");
  const [statusError, setStatusError] = useState("");
  const [unlockedDeck, setUnlockedDeck] = useState(null);
  const [isPracticeSession, setIsPracticeSession] = useState(false);
  const [sessionQuestions, setSessionQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [submittedSummary, setSubmittedSummary] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [endTimestampMs, setEndTimestampMs] = useState(null);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [proctorWarning, setProctorWarning] = useState("");

  // flashcards
  const [flashDeckId, setFlashDeckId] = useState("");
  const [flashProgress, setFlashProgress] = useState({});
  const [examDate, setExamDate] = useState("");

  // No institutional ID any more: a student is identified by their account (email shown to the lecturer, uid used for attempt limits).
  const activeSid = () => user?.email || user?.uid || displayName;

  const handleSubmitQuiz = useCallback(async () => {
    if (!unlockedDeck || submittedSummary || isPracticeSession) return;
    const total = sessionQuestions.length;
    let score = 0;
    const wrongTopics = [];
    const savedAnswers = {};
    sessionQuestions.forEach((q, idx) => {
      const key = q.id || `q-${idx}`;
      const selected = answers[key];
      if (selected !== undefined) savedAnswers[key] = selected;
      if (selected && selected === q.correctAnswer) score += 1;
      else if (q.topic) wrongTopics.push(q.topic);
    });
    const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
    const passMark = Number(unlockedDeck.rules?.passingScore ?? 60);
    const mostMissed = Object.entries(wrongTopics.reduce((m, t) => ({ ...m, [t]: (m[t] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0]?.[0];
    const sid = activeSid();
    const maxAttempts = maxAttemptsFor(unlockedDeck.rules);
    const completedAttempts = countStudentAttempts(submissions, unlockedDeck.id, user?.uid, user?.email);

    const record = {
      id: `res-${user?.uid || "anon"}-${Date.now()}`,
      deckId: unlockedDeck.id,
      deckTitle: unlockedDeck.title,
      joinCode: unlockedDeck.joinCode || "",
      lecturerUid: unlockedDeck.ownerUid || "",
      studentUid: user?.uid || "",
      studentName: displayName,
      studentId: sid,
      score, total, percentage, passMark,
      attemptNumber: completedAttempts + 1,
      maxAttempts,
      passed: percentage >= passMark,
      weakTopic: mostMissed || "None",
      answers: savedAnswers,
      tabSwitches,
      isPractice: false,
      submittedAt: new Date().toISOString(),
    };

    setSubmittedSummary(record);
    setSecondsLeft(null);
    setEndTimestampMs(null);
    try { sessionStorage.removeItem(attemptKey(unlockedDeck.id, sid)); } catch { /* ignore */ }
    const persistedRecord = await onQuizSubmitted?.(record);
    if (persistedRecord) setSubmittedSummary(persistedRecord);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlockedDeck, submittedSummary, isPracticeSession, sessionQuestions, answers, tabSwitches, user, displayName, submissions, onQuizSubmitted]);

  // countdown
  useEffect(() => {
    if (!unlockedDeck || submittedSummary || isPracticeSession || !endTimestampMs) return undefined;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((endTimestampMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        notify("Time is up — your quiz was submitted automatically.", "warning");
        handleSubmitQuiz();
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [unlockedDeck, submittedSummary, isPracticeSession, endTimestampMs, handleSubmitQuiz, notify]);

  // persist an in-progress attempt so a refresh doesn't lose it
  useEffect(() => {
    if (!unlockedDeck || submittedSummary || isPracticeSession) return;
    try {
      sessionStorage.setItem(attemptKey(unlockedDeck.id, activeSid()), JSON.stringify({ questions: sessionQuestions, answers, endTimestampMs, tabSwitches }));
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlockedDeck, submittedSummary, isPracticeSession, sessionQuestions, answers, endTimestampMs, tabSwitches]);

  // tab-switch proctoring + leave warning
  const peerHelpGuarded = !isPracticeSession && !submittedSummary && Boolean(unlockedDeck?.rules?.preventPeerHelp);
  useEffect(() => {
    if (!peerHelpGuarded) return undefined;
    const onVis = () => {
      if (document.hidden) {
        setTabSwitches((p) => p + 1);
        setProctorWarning("Tab switch detected. Staying on the quiz tab is required during this assessment.");
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [peerHelpGuarded]);

  const gradedRunning = Boolean(unlockedDeck) && !isPracticeSession && !submittedSummary;
  useEffect(() => {
    if (!gradedRunning) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [gradedRunning]);

  const publishedLecturerDecks = decks.filter((d) => d.published !== false && !d.isPracticeOnly);
  const myPracticeDecks = decks.filter((d) => d.isPracticeOnly && (!d.ownerUid || d.ownerUid === user?.uid));

  const myResults = useMemo(
    () => submissions.filter((s) => !s.isPractice && (!s.studentUid || s.studentUid === user?.uid)),
    [submissions, user?.uid]
  );
  const stats = useMemo(() => {
    const n = myResults.length;
    const avg = n ? Math.round(myResults.reduce((a, r) => a + (r.percentage || 0), 0) / n) : 0;
    const best = n ? Math.max(...myResults.map((r) => r.percentage || 0)) : 0;
    const passed = myResults.filter((r) => r.passed).length;
    return { n, avg, best, passed };
  }, [myResults]);

  const beginSession = (deckToStart, practiceMode, sid, forceFresh = false) => {
    const rules = deckToStart.rules || {};
    if (!practiceMode) {
      const limit = maxAttemptsFor(rules);
      const used = countStudentAttempts(submissions, deckToStart.id, user?.uid, user?.email);
      if (limit > 0 && used >= limit) {
        setStatusError(`You have used all ${limit} allowed attempt${limit === 1 ? "" : "s"} for this quiz.`);
        notify("Attempt limit reached for this quiz.", "warning");
        return;
      }
    }
    const qs = Array.isArray(deckToStart.questions) ? deckToStart.questions : [];

    if (!practiceMode && !forceFresh) {
      try {
        const raw = sessionStorage.getItem(attemptKey(deckToStart.id, sid));
        const saved = raw ? JSON.parse(raw) : null;
        if (saved?.questions?.length) {
          const restoredEnd = Number(saved.endTimestampMs) || 0;
          if (!restoredEnd || restoredEnd > Date.now()) {
            setUnlockedDeck(deckToStart); setIsPracticeSession(false);
            setSessionQuestions(saved.questions); setAnswers(saved.answers || {});
            setTabSwitches(Number(saved.tabSwitches) || 0); setSubmittedSummary(null); setProctorWarning("");
            setEndTimestampMs(restoredEnd || null);
            setSecondsLeft(restoredEnd ? Math.max(0, Math.ceil((restoredEnd - Date.now()) / 1000)) : null);
            setStatusError(""); onSelectDeck?.(deckToStart);
            notify("Resumed your in-progress attempt.", "info");
            navigate("/student/quiz");
            return;
          }
        }
      } catch { /* ignore */ }
    }

    const prepared = rules.shuffleQuestions ? shuffleList(qs) : qs;
    const limitMins = Number(rules.timeLimitMins) || 15;
    setUnlockedDeck(deckToStart); setIsPracticeSession(practiceMode);
    setSessionQuestions(prepared); setAnswers({}); setSubmittedSummary(null); setTabSwitches(0); setProctorWarning("");
    setEndTimestampMs(practiceMode ? null : Date.now() + limitMins * 60000);
    setSecondsLeft(practiceMode ? null : limitMins * 60);
    setStatusError(""); onSelectDeck?.(deckToStart);
    navigate("/student/quiz");
  };

  const exitQuiz = () => {
    setUnlockedDeck(null); setFoundDeck(null); setSubmittedSummary(null); setSessionQuestions([]); setAnswers({});
    setEnteredPassword(""); setSearchCode(""); setProctorWarning("");
    navigate("/student/find");
  };

  const handlePracticeDeckCreated = (createdDeck) => {
    if (!createdDeck) return;
    const practiceDeck = {
      ...createdDeck, published: false, isPracticeOnly: true, ownerUid: user?.uid || "student-local",
      rules: { timeLimitMins: 30, passingScore: 50, allowMultipleAttempts: true, showAnswersAfterSubmit: true, disableAi: false, preventPeerHelp: false },
    };
    onDeckCreated?.(practiceDeck);
    beginSession(practiceDeck, true, activeSid());
  };

  const handleSearchQuiz = (e) => {
    e.preventDefault();
    setStatusError(""); setFoundDeck(null); setUnlockedDeck(null); setEnteredPassword(""); setSubmittedSummary(null);
    const trimmedId = activeSid();
    const code = searchCode.trim().toUpperCase();
    if (!code) return setStatusError("Enter the published quiz code to locate the quiz.");

    const matched = publishedLecturerDecks.find((d) => String(d.joinCode || d.classCode || "").trim().toUpperCase() === code);
    if (!matched) return setStatusError("No active quiz found for that code.");
    const rules = matched.rules || {};
    if (isPastDeadline(rules)) return setStatusError("The submission deadline for this quiz has passed.");

    const maxAttempts = maxAttemptsFor(rules);
    const completedAttempts = countStudentAttempts(submissions, matched.id, user?.uid, user?.email || trimmedId);
    if (maxAttempts > 0 && completedAttempts >= maxAttempts) {
      return setStatusError(`You have used all ${maxAttempts} allowed attempt${maxAttempts === 1 ? "" : "s"} for this quiz.`);
    }

    setFoundDeck(matched);
    if (!matched.accessPassword) beginSession(matched, false, trimmedId);
  };

  const handleUnlockWithPassword = (e) => {
    e.preventDefault();
    setStatusError("");
    if (!foundDeck) return;
    if (isPastDeadline(foundDeck.rules)) return setStatusError("The submission deadline for this quiz has passed.");
    if (enteredPassword !== String(foundDeck.accessPassword || "")) return setStatusError("Incorrect quiz password.");
    beginSession(foundDeck, false, activeSid());
  };

  const confirmSubmit = async () => {
    const unanswered = sessionQuestions.filter((q, i) => answers[q.id || `q-${i}`] === undefined).length;
    const ok = await confirm({
      title: "Submit your quiz?",
      message: unanswered > 0
        ? `You have ${unanswered} unanswered question${unanswered > 1 ? "s" : ""}. Unanswered questions score zero and you cannot change answers after submitting.`
        : "You cannot change your answers after submitting.",
      confirmLabel: "Submit quiz",
    });
    if (ok) handleSubmitQuiz();
  };

  const jumpTo = (idx) => document.getElementById(`q-card-${idx}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  const aiBlocked = !isPracticeSession && Boolean(unlockedDeck?.rules?.disableAi);
  const revealAnswers = Boolean(submittedSummary) && (unlockedDeck?.rules?.showAnswersAfterSubmit ?? true);
  const answeredCount = sessionQuestions.filter((q, i) => answers[q.id || `q-${i}`] !== undefined).length;

  // ---------- flashcards ----------
  const flashDecks = useMemo(() => {
    const attempted = new Set(myResults.map((r) => r.deckId));
    const fromLecturer = publishedLecturerDecks.filter(
      (d) => d.rules?.showAnswersAfterSubmit !== false && (attempted.has(d.id) || d.id === "sample-deck-1")
    );
    return [...myPracticeDecks, ...fromLecturer];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decks, myResults, user?.uid]);
  const flashDeck = flashDecks.find((d) => d.id === flashDeckId) || null;

  useEffect(() => {
    if (!flashDeckId || !user?.uid) return;
    let cancelled = false;
    setFlashProgress({});
    getDoc(doc(db, "users", user.uid, "flashcards", flashDeckId))
      .then((snap) => {
        if (cancelled || !snap.exists()) return;
        setFlashProgress(snap.data().progress || {});
        setExamDate(snap.data().examDate || "");
      })
      .catch((err) => console.warn("Could not load flashcard progress:", err.message));
    return () => { cancelled = true; };
  }, [flashDeckId, user?.uid]);

  const saveFlash = async (progress, exam) => {
    try {
      await setDoc(doc(db, "users", user.uid, "flashcards", flashDeckId), { progress, examDate: exam || "", updatedAt: new Date().toISOString() }, { merge: true });
    } catch (err) {
      notify("Could not save flashcard progress (check Firestore rules).", "warning");
      console.warn(err.message);
    }
  };

  const handleRateCard = (cardId, _label, schedule) => {
    const next = { ...flashProgress, [cardId]: schedule };
    setFlashProgress(next);
    saveFlash(next, examDate);
  };

  // ======================= LAYOUT (pages render through <Outlet/>) =======================
  const onQuizRoute = location.pathname.startsWith("/student/quiz");
  const isHome = location.pathname === "/student" || location.pathname === "/student/";
  const sessionActive = Boolean(unlockedDeck) && !submittedSummary;

  const ctx = {
    user, threads, displayName, decks, submissions, stats, myResults, publishedLecturerDecks, myPracticeDecks,
    // find quiz
    searchCode, setSearchCode, foundDeck, enteredPassword, setEnteredPassword,
    statusError, handleSearchQuiz, handleUnlockWithPassword,
    // quiz session
    unlockedDeck, isPracticeSession, sessionQuestions, answers, setAnswers, submittedSummary, secondsLeft,
    tabSwitches, proctorWarning, setProctorWarning, peerHelpGuarded, aiBlocked, revealAnswers, answeredCount,
    confirmSubmit, jumpTo, exitQuiz, beginSession, activeSid,
    // practice
    handlePracticeDeckCreated,
    // flashcards
    flashDecks, flashDeck, flashDeckId, setFlashDeckId, flashProgress, examDate, setExamDate, saveFlash, handleRateCard,
    // ai
    onAskTutor, onOpenAi,
  };

  const groups = [
    { title: "Learn", items: [
      { to: "/student", icon: Home, label: "Home", end: true },
      { to: "/student/find", icon: Search, label: "Find Quiz" },
      { to: "/student/practice", icon: BookOpenCheck, label: "Practice Builder", count: myPracticeDecks.length },
      { to: "/student/flashcards", icon: Layers, label: "Flashcards" },
      { to: "/student/tutor", icon: Bot, label: "AI Tutor" },
    ] },
    { title: "Progress", items: [
      { to: "/student/results", icon: ClipboardList, label: "My Results", count: myResults.length },
      { to: "/student/performance", icon: Activity, label: "Performance" },
      { to: "/student/mistakes", icon: AlertTriangle, label: "Mistakes" },
      { to: "/student/planner", icon: CalendarDays, label: "Study Planner" },
      { to: "/student/leaderboard", icon: Trophy, label: "Leaderboard" },
    ] },
    { title: "Connect", items: [
      { to: "/student/messages", icon: MessageSquare, label: "Messages", count: unreadMessages, attn: true },
    ] },
  ];

  return (
    <div className={`dashShell ${onQuizRoute ? "noSide" : ""}`}>
      {!onQuizRoute && <SideNav groups={groups} label="Student sections" />}

      <div className="dashMain">
        {isHome && (
          <div className="heroBanner">
            <div>
              <h2>Hi, {firstNameOf(displayName)}</h2>
              <p>Ready to study smarter today? Take a quiz, practise from your notes, or review flashcards.</p>
            </div>
            <div className="heroActions">
              <button className="primaryBtn" onClick={() => navigate("/student/find")}><Search size={16} /> Find a quiz</button>
              <button className="secondaryBtn" onClick={() => navigate("/student/practice")}><BookOpenCheck size={16} /> Build practice quiz</button>
            </div>
          </div>
        )}

        {sessionActive && !onQuizRoute && (
          <div className="resumeBanner">
            <span className="row" style={{ gap: ".5rem" }}>
              <Timer size={18} /> {isPracticeSession ? "Practice" : "Quiz"} in progress: {unlockedDeck.title}
              {!isPracticeSession && secondsLeft !== null ? ` • ${formatTimer(secondsLeft)} left` : ""}
            </span>
            <button className="primaryBtn btnSm" onClick={() => navigate("/student/quiz")}>Resume <ArrowRight size={14} /></button>
          </div>
        )}

        <div key={location.pathname} className="pageEnter">
          <Outlet context={ctx} />
        </div>
      </div>
    </div>
  );
}
