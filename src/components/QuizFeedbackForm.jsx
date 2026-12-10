import React, { useState } from "react";
import { Link } from "react-router-dom";
import { collection, doc, writeBatch } from "firebase/firestore";
import { Flag, MessageSquare, Send } from "lucide-react";
import { db } from "../firebase/config";
import { useToast } from "./ui/Toast";
import Stars from "./ui/Stars";

const DIFFICULTY = [["easy", "Too easy"], ["fair", "About right"], ["hard", "Too hard"]];

// Student feedback for the lecturer after a quiz. Creates one thread per quiz attempt: id = fb_<resultId>.
export default function QuizFeedbackForm({ user, result, questions = [], threads = [], defaultOpen = false, onSent }) {
  const { notify } = useToast();
  const [open, setOpen] = useState(defaultOpen);
  const [difficulty, setDifficulty] = useState("");
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [flagged, setFlagged] = useState({});
  const [sending, setSending] = useState(false);

  const threadId = `fb_${result?.id}`;
  const existing = threads.find((t) => t.id === threadId);

  if (!result?.id || !result?.lecturerUid) return null;

  if (existing) {
    return (
      <div className="card row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: ".5rem" }}>
        <span><MessageSquare size={16} style={{ verticalAlign: "-3px" }} /> You already sent feedback for this quiz.</span>
        <Link to={`/student/messages?t=${existing.id}`} className="secondaryBtn btnSm" style={{ textDecoration: "none" }}>
          {existing.studentUnread ? "New reply from your lecturer" : "Open conversation"}
        </Link>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="card row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: ".5rem" }}>
        <span><MessageSquare size={16} style={{ verticalAlign: "-3px" }} /> How was this quiz? Your lecturer can read and reply.</span>
        <button type="button" className="secondaryBtn btnSm" onClick={() => setOpen(true)}>Give feedback</button>
      </div>
    );
  }

  // map first, then filter, so the fallback id keeps the question's real position
  const flags = questions
    .map((q, i) => ({ qid: q.id || `q-${i}`, text: String(q.question || "").slice(0, 160) }))
    .filter((f) => flagged[f.qid]);
  const hasContent = comment.trim() || flags.length || rating || difficulty;

  const submit = async (e) => {
    e.preventDefault();
    if (!hasContent) return notify("Add a rating, a comment or flag a question first.", "warning");
    setSending(true);
    const now = new Date().toISOString();
    const text = comment.trim() || "(No written comment: rating or flagged questions only.)";
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, "threads", threadId), {
        kind: "quiz_feedback", resultId: result.id, deckId: result.deckId, deckTitle: result.deckTitle || "Quiz",
        lecturerUid: result.lecturerUid, studentUid: user.uid,
        studentName: anonymous ? "Anonymous student" : user.name || "Student", anonymous,
        difficulty, rating, flags, status: "open",
        lecturerUnread: true, studentUnread: false,
        createdAt: now, lastMessageAt: now, lastMessagePreview: text.slice(0, 120),
      });
      batch.set(doc(collection(db, "threads", threadId, "messages")), { senderUid: user.uid, senderRole: "student", text, createdAt: now });
      await batch.commit();
      notify("Feedback sent to your lecturer.", "success");
      onSent?.(threadId);
    } catch (err) {
      notify(`Could not send feedback: ${err.message}`, "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <form className="card stack" onSubmit={submit}>
      <h3 className="cardTitle"><MessageSquare size={18} /> Feedback on “{result.deckTitle}”</h3>

      <div className="row" style={{ flexWrap: "wrap", gap: ".5rem", alignItems: "center" }}>
        <span className="muted">Difficulty</span>
        {DIFFICULTY.map(([v, label]) => (
          <button key={v} type="button" className={`chip ${difficulty === v ? "active" : ""}`} onClick={() => setDifficulty(difficulty === v ? "" : v)}>{label}</button>
        ))}
      </div>

      <div className="row" style={{ gap: ".75rem", alignItems: "center" }}>
        <span className="muted">Overall</span>
        <Stars value={rating} onChange={setRating} />
      </div>

      {questions.length > 0 && (
        <details>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}><Flag size={14} style={{ verticalAlign: "-2px" }} /> Report a question as unclear or wrong {flags.length > 0 && `(${flags.length})`}</summary>
          <div className="stack" style={{ gap: ".4rem", marginTop: ".6rem", maxHeight: 220, overflowY: "auto" }}>
            {questions.map((q, i) => {
              const key = q.id || `q-${i}`;
              return (
                <label key={key} className="row" style={{ gap: ".5rem", alignItems: "flex-start", cursor: "pointer" }}>
                  <input type="checkbox" checked={Boolean(flagged[key])} onChange={() => setFlagged((p) => ({ ...p, [key]: !p[key] }))} />
                  <span><strong>Q{i + 1}.</strong> {String(q.question || "").slice(0, 140)}</span>
                </label>
              );
            })}
          </div>
        </details>
      )}

      <label className="stack" style={{ gap: ".35rem" }}>
        <span>Comment (optional)</span>
        <textarea rows={4} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="What was clear? What was confusing? Anything you want your lecturer to know?" />
      </label>

      <label className="row" style={{ gap: ".5rem", cursor: "pointer" }}>
        <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
        <span>Hide my name from the lecturer <span className="muted">(they can still reply to you here)</span></span>
      </label>

      <div className="row" style={{ gap: ".5rem" }}>
        <button className="primaryBtn" type="submit" disabled={sending || !hasContent}><Send size={16} /> {sending ? "Sending..." : "Send feedback"}</button>
        <button className="secondaryBtn" type="button" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
