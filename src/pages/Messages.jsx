import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { collection, doc, onSnapshot, orderBy, query, updateDoc, writeBatch } from "firebase/firestore";
import { CheckCircle2, Flag, Inbox, MessageSquare, Plus, RotateCcw, Send } from "lucide-react";
import { db } from "../firebase/config";
import { useToast } from "../components/ui/Toast";
import PageHeader from "../components/ui/PageHeader";
import Stars from "../components/ui/Stars";
import QuizFeedbackForm from "../components/QuizFeedbackForm";
import styles from "./Messages.module.css";

const DIFF_LABEL = { easy: "Too easy", fair: "About right", hard: "Too hard" };
const when = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

export default function Messages() {
  const ctx = useOutletContext();
  const { user, threads = [], decks = [] } = ctx;
  const isLecturer = user.role === "lecturer";
  const { notify } = useToast();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get("t");
  const newResultId = params.get("new");
  const [composeOpen, setComposeOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [loaded, setLoaded] = useState({ id: null, list: [] });
  const bottomRef = useRef(null);

  const selected = threads.find((t) => t.id === selectedId) || null;
  const myUnreadField = isLecturer ? "lecturerUnread" : "studentUnread";
  const selectedUnread = Boolean(selected?.[myUnreadField]);

  // live messages of the open thread
  useEffect(() => {
    if (!selectedId) return undefined;
    return onSnapshot(
      query(collection(db, "threads", selectedId, "messages"), orderBy("createdAt")),
      (snap) => setLoaded({ id: selectedId, list: snap.docs.map((d) => ({ id: d.id, ...d.data() })) }),
      () => setLoaded({ id: selectedId, list: [] }),
    );
  }, [selectedId]);
  const messages = loaded.id === selectedId ? loaded.list : [];

  useEffect(() => { bottomRef.current?.scrollIntoView({ block: "end" }); }, [messages.length, selectedId]);

  // opening a thread marks it read for me
  useEffect(() => {
    if (selectedId && selectedUnread) updateDoc(doc(db, "threads", selectedId), { [myUnreadField]: false }).catch(() => {});
  }, [selectedId, selectedUnread, myUnreadField]);

  const shown = useMemo(() => {
    if (filter === "unread") return threads.filter((t) => t[myUnreadField]);
    if (filter === "open" || filter === "resolved") return threads.filter((t) => t.status === filter);
    if (filter === "flagged") return threads.filter((t) => (t.flags || []).length > 0);
    return threads;
  }, [threads, filter, myUnreadField]);

  const select = (id) => { setComposeOpen(false); setParams(id ? { t: id } : {}); };
  const nameOf = (t) => (isLecturer ? t.studentName || "Student" : "Your lecturer");

  const send = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !selected) return;
    setSending(true);
    const now = new Date().toISOString();
    try {
      const batch = writeBatch(db);
      batch.set(doc(collection(db, "threads", selected.id, "messages")), { senderUid: user.uid, senderRole: user.role, text, createdAt: now });
      batch.update(doc(db, "threads", selected.id), {
        lastMessageAt: now, lastMessagePreview: text.slice(0, 120), status: "open",
        [isLecturer ? "studentUnread" : "lecturerUnread"]: true, [myUnreadField]: false,
      });
      await batch.commit();
      setDraft("");
    } catch (err) {
      notify(`Could not send: ${err.message}`, "error");
    } finally {
      setSending(false);
    }
  };

  const setStatus = async (status) => {
    try { await updateDoc(doc(db, "threads", selected.id), { status }); } catch (err) { notify(err.message, "error"); }
  };

  // ---------- lecturer: start a personal message ----------
  const students = useMemo(() => {
    if (!isLecturer) return [];
    const seen = new Map();
    [...(ctx.submissions || [])]
      .filter((s) => !s.isPractice && s.studentUid && s.lecturerUid === user.uid && s.id)
      .sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)))
      .forEach((s) => { const k = `${s.studentUid}_${s.deckId}`; if (!seen.has(k)) seen.set(k, s); });
    return [...seen.values()];
  }, [isLecturer, ctx.submissions, user.uid]);

  const startDirect = async (resultId, text) => {
    const s = students.find((x) => x.id === resultId);
    if (!s || !text.trim()) return;
    const id = `dm_${s.id}`;
    if (threads.some((t) => t.id === id)) { select(id); notify("A conversation with this student already exists. Opened it.", "info"); return; }
    const now = new Date().toISOString();
    const clean = text.trim();
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, "threads", id), {
        kind: "direct", resultId: s.id, deckId: s.deckId, deckTitle: s.deckTitle || "Quiz",
        lecturerUid: user.uid, studentUid: s.studentUid, studentName: s.studentName || "Student", anonymous: false,
        status: "open", lecturerUnread: false, studentUnread: true,
        createdAt: now, lastMessageAt: now, lastMessagePreview: clean.slice(0, 120),
      });
      batch.set(doc(collection(db, "threads", id, "messages")), { senderUid: user.uid, senderRole: "lecturer", text: clean, createdAt: now });
      await batch.commit();
      select(id);
    } catch (err) {
      notify(`Could not send: ${err.message}`, "error");
    }
  };

  // ---------- student: give feedback from the Results page link ----------
  const feedbackResult = !isLecturer && newResultId ? (ctx.myResults || []).find((r) => r.id === newResultId) : null;

  const conversation = selected ? (
    <section className={`card ${styles.convo}`}>
      <div className={styles.head}>
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: ".5rem" }}>
          <div>
            <h2 className="cardTitle" style={{ margin: 0 }}>{nameOf(selected)}</h2>
            <span className="muted" style={{ fontSize: ".85rem" }}>{selected.deckTitle} · {selected.kind === "direct" ? "Personal message" : "Quiz feedback"}</span>
          </div>
          {isLecturer && (selected.status === "resolved"
            ? <button className="secondaryBtn btnSm" onClick={() => setStatus("open")}><RotateCcw size={14} /> Reopen</button>
            : <button className="secondaryBtn btnSm" onClick={() => setStatus("resolved")}><CheckCircle2 size={14} /> Mark resolved</button>)}
        </div>
        {(selected.difficulty || selected.rating > 0) && (
          <div className="row" style={{ gap: ".6rem", flexWrap: "wrap", alignItems: "center" }}>
            {selected.difficulty && <span className="badge brand">{DIFF_LABEL[selected.difficulty]}</span>}
            {selected.rating > 0 && <Stars value={selected.rating} />}
          </div>
        )}
        {(selected.flags || []).length > 0 && (
          <div>
            <strong style={{ fontSize: ".85rem" }}><Flag size={13} style={{ verticalAlign: "-2px" }} /> Reported questions</strong>
            <ul className={styles.flagList}>{selected.flags.map((f) => <li key={f.qid}>{f.text}</li>)}</ul>
          </div>
        )}
      </div>

      <div className={styles.msgs}>
        {messages.map((m) => (
          <div key={m.id} className={`${styles.bubble} ${m.senderUid === user.uid ? styles.mine : ""}`}>
            {m.text}
            <div className={styles.meta}>{m.senderUid === user.uid ? "You" : m.senderRole === "lecturer" ? "Lecturer" : nameOf(selected)} · {when(m.createdAt)}</div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <form className={styles.composer} onSubmit={send}>
        <textarea rows={3} maxLength={2000} value={draft} onChange={(e) => setDraft(e.target.value)}
          placeholder={isLecturer ? "Write a reply..." : "Write a reply to your lecturer..."} />
        <div><button className="primaryBtn" type="submit" disabled={sending || !draft.trim()}><Send size={16} /> {sending ? "Sending..." : "Send"}</button></div>
      </form>
    </section>
  ) : null;

  return (
    <div className="stack">
      <PageHeader icon={<MessageSquare size={22} />} tone="sky" title="Messages"
        subtitle={isLecturer ? "Feedback from your students and personal messages." : "Feedback you sent and replies from your lecturers."}>
        {isLecturer && <button className="primaryBtn" onClick={() => { setParams({}); setComposeOpen(true); }}><Plus size={16} /> New message</button>}
      </PageHeader>

      <div className={styles.layout}>
        <div className="stack" style={{ gap: ".6rem" }}>
          <div className="row" style={{ flexWrap: "wrap", gap: ".35rem" }}>
            {["all", "unread", "open", "resolved", ...(isLecturer ? ["flagged"] : [])].map((f) => (
              <button key={f} type="button" className={`chip ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>{f[0].toUpperCase() + f.slice(1)}</button>
            ))}
          </div>
          <div className={styles.list}>
            {shown.length === 0 && <div className="featureEmpty"><Inbox size={25} /><p>{threads.length === 0 ? "No messages yet." : "Nothing matches this filter."}</p></div>}
            {shown.map((t) => (
              <button key={t.id} type="button" className={`${styles.item} ${t.id === selectedId ? styles.itemActive : ""}`} onClick={() => select(t.id)}>
                <span className={styles.itemTop}><span>{nameOf(t)}</span>{t[myUnreadField] && <i className={styles.dot} aria-label="Unread" />}</span>
                <span className={styles.itemSub}>{t.deckTitle} · {t.status === "resolved" ? "Resolved" : t.kind === "direct" ? "Personal" : "Feedback"}</span>
                <span className={styles.itemSub}>{t.lastMessagePreview}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          {composeOpen && isLecturer && <NewMessage students={students} onSend={startDirect} onCancel={() => setComposeOpen(false)} />}
          {!composeOpen && feedbackResult && !selected && (
            <QuizFeedbackForm user={user} threads={threads} defaultOpen
              result={{ id: feedbackResult.id, deckId: feedbackResult.deckId, deckTitle: feedbackResult.deckTitle, lecturerUid: feedbackResult.lecturerUid }}
              questions={decks.find((d) => d.id === feedbackResult.deckId)?.questions || []}
              onSent={(id) => select(id)} />
          )}
          {!composeOpen && conversation}
          {!composeOpen && !selected && !feedbackResult && (
            <div className="card featureEmpty">
              <MessageSquare size={25} />
              <p>{isLecturer ? "Select a conversation, or start a new message to a student." : "Select a conversation. To send feedback on a quiz, open My Results and choose Give feedback."}</p>
              {!isLecturer && <Link to="/student/results" className="secondaryBtn btnSm" style={{ textDecoration: "none" }}>Go to My Results</Link>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function NewMessage({ students, onSend, onCancel }) {
  const [resultId, setResultId] = useState("");
  const [text, setText] = useState("");
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); onSend(resultId, text); }}>
      <h2 className="cardTitle">New personal message</h2>
      {students.length === 0 ? (
        <p className="muted">You can message students once they have submitted one of your quizzes.</p>
      ) : (
        <>
          <label className="stack" style={{ gap: ".35rem" }}>
            <span>Student</span>
            <select value={resultId} onChange={(e) => setResultId(e.target.value)}>
              <option value="">Choose a student...</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.studentName || "Student"} — {s.deckTitle} ({s.percentage}%)</option>)}
            </select>
          </label>
          <label className="stack" style={{ gap: ".35rem" }}>
            <span>Message</span>
            <textarea rows={5} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message the student will see in their Messages page." />
          </label>
        </>
      )}
      <div className="row" style={{ gap: ".5rem" }}>
        {students.length > 0 && <button className="primaryBtn" type="submit" disabled={!resultId || !text.trim()}><Send size={16} /> Send</button>}
        <button className="secondaryBtn" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
