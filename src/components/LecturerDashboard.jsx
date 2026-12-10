import React, { useState, useEffect, useMemo } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Home, Wand2, BookOpen, SlidersHorizontal, BarChart3, Trophy, EyeOff, Plus, Database, Crown, MessageSquare } from "lucide-react";
import { downloadCsv } from "../utils/csv";
import { useToast, useConfirm } from "./ui/Toast";
import SideNav from "./ui/SideNav";
import { useThreads } from "../utils/useThreads";
import { firstNameOf } from "../utils/quizHelpers";

// 5 chars from an unambiguous alphabet: far fewer collisions than the old 4-digit code
function generateJoinCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 5; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `QM-${out}`;
}

function toDatetimeLocalValue(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const NO_QUESTIONS = [];

export default function LecturerDashboard({ user, decks = [], activeDeck, submissions = [], onSelectDeck, onDeckCreated, onDeleteDeck }) {
  const { threads, unread: unreadMessages } = useThreads(user);
  const { notify } = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();
  const lecturerName = user?.name || "Lecturer";

  const [joinCode, setJoinCode] = useState(() => activeDeck?.joinCode || generateJoinCode());
  const [accessPassword, setAccessPassword] = useState(() => activeDeck?.accessPassword || "");
  const [timeLimitMins, setTimeLimitMins] = useState(15);
  const [passingScore, setPassingScore] = useState(60);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [deadlineAt, setDeadlineAt] = useState("");
  const [flags, setFlags] = useState({ shuffleQuestions: false, allowMultipleAttempts: true, showAnswersAfterSubmit: true, disableAi: false, preventPeerHelp: false });
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState({ key: "submittedAt", dir: "desc" });

  useEffect(() => {
    if (!activeDeck) return;
    const r = activeDeck.rules || {};
    setJoinCode(activeDeck.joinCode || generateJoinCode());
    setAccessPassword(activeDeck.accessPassword || "");
    setTimeLimitMins(r.timeLimitMins ?? 15);
    setPassingScore(r.passingScore ?? 60);
    // Legacy quizzes keep their previous behaviour: false meant one attempt; true meant unlimited.
    setMaxAttempts(r.maxAttempts !== undefined ? Number(r.maxAttempts) : (r.allowMultipleAttempts === false ? 1 : (activeDeck.published ? 0 : 3)));
    setDeadlineAt(toDatetimeLocalValue(r.deadlineAt));
    setFlags({
      shuffleQuestions: Boolean(r.shuffleQuestions),
      allowMultipleAttempts: r.allowMultipleAttempts ?? true,
      showAnswersAfterSubmit: r.showAnswersAfterSubmit ?? true,
      disableAi: Boolean(r.disableAi),
      preventPeerHelp: Boolean(r.preventPeerHelp),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDeck?.id]);

  const questions = Array.isArray(activeDeck?.questions) ? activeDeck.questions : NO_QUESTIONS;
  const isPublished = Boolean(activeDeck?.published);
  const quizTitle = activeDeck?.title || "No quiz selected";
  const selectableDecks = decks.filter((d) => !d.isPracticeOnly);
  const isSample = activeDeck?.id === "sample-deck-1";

  const buildRules = () => {
    const attemptLimit = Math.max(0, Math.min(50, Math.floor(Number(maxAttempts) || 0)));
    return {
      timeLimitMins: Math.max(1, Number(timeLimitMins) || 15),
      passingScore: Math.min(100, Math.max(0, Number(passingScore) || 0)),
      deadlineAt: deadlineAt ? new Date(deadlineAt).toISOString() : "",
      ...flags,
      maxAttempts: attemptLimit,
      // Keep the legacy flag for older Quizmania screens/data consumers. Zero means unlimited.
      allowMultipleAttempts: attemptLimit === 0 || attemptLimit > 1,
    };
  };

  const handlePublish = () => {
    if (!activeDeck) return;
    const code = (joinCode || generateJoinCode()).trim().toUpperCase();
    // Warn about duplicate codes among this lecturer's own quizzes
    if (decks.some((d) => d.id !== activeDeck.id && d.published && String(d.joinCode).toUpperCase() === code)) {
      return notify("Another published quiz already uses this code. Click “New” to generate a fresh one.", "error");
    }
    setJoinCode(code);
    onDeckCreated?.({ ...activeDeck, published: true, joinCode: code, accessPassword: accessPassword.trim(), publishedAt: new Date().toISOString(), rules: buildRules(), questions });
  };

  const handleUnpublish = () => {
    onDeckCreated?.({ ...activeDeck, published: false });
    notify("Quiz unpublished — students can no longer open it.", "info");
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: "Delete this quiz?",
      message: `“${quizTitle}” will be removed permanently. Existing student results are kept.`,
      confirmLabel: "Delete quiz",
      danger: true,
    });
    if (ok) onDeleteDeck?.(activeDeck.id);
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeDeck?.joinCode || joinCode);
      notify("Quiz code copied.", "success", 2200);
    } catch { notify("Could not access the clipboard.", "error"); }
  };

  const deckResults = useMemo(
    () => submissions.filter((s) => !activeDeck?.id || s.deckId === activeDeck.id),
    [submissions, activeDeck?.id]
  );

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = deckResults.filter((s) => !q || String(s.studentId || "").toLowerCase().includes(q) || String(s.studentName || "").toLowerCase().includes(q));
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      const va = a[sort.key] ?? "", vb = b[sort.key] ?? "";
      return (typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb))) * dir;
    });
  }, [deckResults, filter, sort]);

  const toggleSort = (key) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" }));

  const stats = useMemo(() => {
    const n = deckResults.length;
    const unique = new Set(deckResults.map((r) => r.studentUid || r.studentId)).size;
    const avg = n ? Math.round(deckResults.reduce((a, r) => a + (r.percentage || 0), 0) / n) : 0;
    const pass = n ? Math.round((deckResults.filter((r) => r.passed).length / n) * 100) : 0;
    return { n, unique, avg, pass };
  }, [deckResults]);

  // REAL analytics (replaces the old hard-coded 42% / 48% / 10% "Live Pulse")
  const questionStats = useMemo(
    () => questions.map((q, i) => {
      const key = q.id || `q-${i}`;
      const withAnswer = deckResults.filter((r) => r.answers && r.answers[key] !== undefined);
      const correct = withAnswer.filter((r) => r.answers[key] === q.correctAnswer).length;
      return { q, i, attempts: withAnswer.length, pct: withAnswer.length ? Math.round((correct / withAnswer.length) * 100) : null };
    }),
    [questions, deckResults]
  );
  const hardest = [...questionStats].filter((s) => s.pct !== null).sort((a, b) => a.pct - b.pct)[0];

  const distribution = useMemo(() => {
    const buckets = [0, 0, 0, 0, 0];
    deckResults.forEach((r) => { buckets[Math.min(4, Math.floor((r.percentage || 0) / 20))] += 1; });
    return buckets;
  }, [deckResults]);
  const maxBucket = Math.max(1, ...distribution);

  const exportCsv = () => {
    if (filtered.length === 0) return notify("No results to export yet.", "info");
    downloadCsv(`quizmania-${(activeDeck?.title || "results").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.csv`, [
      ["Student Name", "Student ID", "Quiz Title", "Attempt", "Maximum Attempts", "Score", "Percentage", "Status", "Tab Switches", "Weak Topic", "Submitted At"],
      ...filtered.map((r) => [r.studentName || "Student", r.studentId || "-", r.deckTitle || activeDeck?.title || "", r.attemptNumber || 1, Number(r.maxAttempts) === 0 ? "Unlimited" : (r.maxAttempts ?? "—"), `${r.score}/${r.total}`, `${r.percentage}%`, r.passed ? "Passed" : "Below pass mark", r.tabSwitches ?? 0, r.weakTopic || "None", r.submittedAt || ""]),
    ]);
  };

  const handleDeckGenerated = (deck) => {
    onDeckCreated?.(deck);
    navigate("/lecturer/questions");
  };

  const isHome = location.pathname === "/lecturer" || location.pathname === "/lecturer/";

  const ctx = {
    user, threads, lecturerName, decks, activeDeck, submissions, onSelectDeck, onDeleteDeck,
    joinCode, setJoinCode, accessPassword, setAccessPassword, timeLimitMins, setTimeLimitMins, passingScore, setPassingScore, maxAttempts, setMaxAttempts,
    deadlineAt, setDeadlineAt, flags, setFlags, filter, setFilter, sort, toggleSort,
    questions, isPublished, quizTitle, selectableDecks, isSample,
    handlePublish, handleUnpublish, handleDelete, copyCode, generateJoinCode, handleDeckGenerated,
    deckResults, filtered, stats, questionStats, hardest, distribution, maxBucket, exportCsv,
  };

  const groups = [
    { title: "Build", items: [
      { to: "/lecturer", icon: Home, label: "Home", end: true },
      { to: "/lecturer/create", icon: Wand2, label: "Create Quiz" },
      { to: "/lecturer/questions", icon: BookOpen, label: "Questions", count: questions.length },
      { to: "/lecturer/question-bank", icon: Database, label: "Question Bank" },
    ] },
    { title: "Run", items: [
      { to: "/lecturer/publish", icon: SlidersHorizontal, label: "Publish & Rules" },
      { to: "/lecturer/results", icon: Trophy, label: "Results", count: deckResults.length },
      { to: "/lecturer/analytics", icon: BarChart3, label: "Analytics" },
      { to: "/lecturer/leaderboard", icon: Crown, label: "Leaderboard" },
    ] },
    { title: "Connect", items: [
      { to: "/lecturer/messages", icon: MessageSquare, label: "Messages", count: unreadMessages, attn: true },
    ] },
  ];

  return (
    <div className="dashShell">
      <SideNav groups={groups} label="Lecturer sections" />

      <div className="dashMain">
        {isHome && (
          <div className="heroBanner">
            <div>
              <span className="badge heroBadge">
                {isPublished ? <><span className="liveDot" /> Published</> : <><EyeOff size={12} /> Draft</>}
              </span>
              <h2>Welcome, {firstNameOf(lecturerName)}</h2>
              <p>{quizTitle} • {questions.length} questions</p>
            </div>
            <div className="heroActions">
              <button className="primaryBtn" onClick={() => navigate("/lecturer/create")}><Plus size={16} /> Create quiz</button>
              <button className="secondaryBtn" onClick={() => navigate("/lecturer/publish")}><SlidersHorizontal size={16} /> Publish &amp; rules</button>
            </div>
          </div>
        )}

        {!isHome && selectableDecks.length > 0 && (
          <div className="quizStrip">
            <span className="row" style={{ gap: ".5rem", fontWeight: 600 }}>
              {isPublished ? <span className="badge success"><span className="liveDot" /> Live</span> : <span className="badge warning"><EyeOff size={12} /> Draft</span>}
              {quizTitle}
            </span>
            {selectableDecks.length > 1 && (
              <select aria-label="Switch quiz" value={activeDeck?.id || ""} onChange={(e) => { const f = selectableDecks.find((d) => d.id === e.target.value); if (f) onSelectDeck?.(f); }}>
                {selectableDecks.map((d) => <option key={d.id} value={d.id}>{d.title}{d.published ? " • live" : " • draft"}</option>)}
              </select>
            )}
          </div>
        )}

        <div key={location.pathname} className="pageEnter">
          <Outlet context={ctx} />
        </div>
      </div>
    </div>
  );
}
