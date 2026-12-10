import React, { useEffect, useMemo, useState } from "react";
import { addDoc, collection, deleteDoc, doc, onSnapshot, query, updateDoc, where } from "firebase/firestore";
import { MessageSquare, Send, Trash2, CheckCircle2, RotateCcw, Inbox } from "lucide-react";
import { db } from "../firebase/config";
import { useToast, useConfirm } from "../components/ui/Toast";
import Stars from "../components/ui/Stars";
import PageHeader from "../components/ui/PageHeader";

const CATEGORIES = ["Bug", "Idea", "Question", "Praise"];
const MAX_LEN = 2000;

const when = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

export default function Feedback({ user }) {
  const { notify } = useToast();
  const confirm = useConfirm();
  const isAdmin = user?.role === "admin";
  const [category, setCategory] = useState("Idea");
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");

  // Admins see everyone's feedback; everyone else sees only their own.
  useEffect(() => {
    if (!user?.uid) return undefined;
    const source = isAdmin ? collection(db, "feedback") : query(collection(db, "feedback"), where("uid", "==", user.uid));
    return onSnapshot(
      source,
      (snap) => setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))),
      (err) => notify(`Could not load feedback: ${err.message}`, "error"),
    );
  }, [user?.uid, isAdmin, notify]);

  const visible = useMemo(() => {
    if (filter === "all") return items;
    if (filter === "new" || filter === "resolved") return items.filter((i) => i.status === filter);
    return items.filter((i) => i.category === filter);
  }, [items, filter]);

  const submit = async (e) => {
    e.preventDefault();
    const text = message.trim();
    if (!text) return notify("Please write your feedback first.", "warning");
    setSending(true);
    try {
      await addDoc(collection(db, "feedback"), {
        uid: user.uid, name: user.name || "", email: user.email || "", role: user.role || "student",
        category, rating, message: text, status: "new", createdAt: new Date().toISOString(),
      });
      setMessage(""); setRating(0);
      notify("Thanks! Your feedback was sent.", "success");
    } catch (err) {
      notify(`Could not send feedback: ${err.message}`, "error");
    } finally {
      setSending(false);
    }
  };

  const setStatus = async (item, status) => {
    try { await updateDoc(doc(db, "feedback", item.id), { status }); } catch (err) { notify(err.message, "error"); }
  };
  const remove = async (item) => {
    if (!(await confirm({ title: "Delete this feedback?", message: "This removes it permanently.", confirmLabel: "Delete", danger: true }))) return;
    try { await deleteDoc(doc(db, "feedback", item.id)); } catch (err) { notify(err.message, "error"); }
  };

  const avg = items.filter((i) => i.rating > 0);
  const avgRating = avg.length ? (avg.reduce((s, i) => s + i.rating, 0) / avg.length).toFixed(1) : "–";

  return (
    <main id="main" className="container appMain featurePage stack">
      <PageHeader icon={<MessageSquare size={22} />} title="Feedback" subtitle="Tell us what works, what is broken and what you would like to see next." crumbs={[["/", "Quizmania"], [null, "Feedback"]]} />

      <section className="card">
        <h2 className="cardTitle"><span className="iconBubble"><Send size={17} /></span> Send feedback</h2>
        <form className="stack" onSubmit={submit} style={{ marginTop: ".75rem" }}>
          <div className="row" style={{ flexWrap: "wrap", gap: ".5rem" }}>
            {CATEGORIES.map((c) => (
              <button key={c} type="button" className={`chip ${category === c ? "active" : ""}`} onClick={() => setCategory(c)}>{c}</button>
            ))}
          </div>
          <div className="row" style={{ gap: ".75rem", alignItems: "center" }}>
            <span className="muted">Overall rating (optional)</span>
            <Stars value={rating} onChange={setRating} />
          </div>
          <label className="stack" style={{ gap: ".35rem" }}>
            <span>Your message</span>
            <textarea rows={5} maxLength={MAX_LEN} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Describe the problem or idea. Include the page you were on if it is a bug." />
            <span className="muted" style={{ fontSize: ".78rem", textAlign: "right" }}>{message.length}/{MAX_LEN}</span>
          </label>
          <div><button className="primaryBtn" type="submit" disabled={sending || !message.trim()}><Send size={16} /> {sending ? "Sending..." : "Send feedback"}</button></div>
        </form>
      </section>

      <section className="card">
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: ".75rem" }}>
          <div>
            <h2 className="cardTitle">{isAdmin ? "All feedback" : "Your feedback"}</h2>
            <p className="muted" style={{ margin: 0 }}>{items.length} total{isAdmin ? ` · average rating ${avgRating}` : ""}</p>
          </div>
          {isAdmin && (
            <div className="row" style={{ flexWrap: "wrap", gap: ".4rem" }}>
              {["all", "new", "resolved", ...CATEGORIES].map((f) => (
                <button key={f} type="button" className={`chip ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>{f === "all" ? "All" : f[0].toUpperCase() + f.slice(1)}</button>
              ))}
            </div>
          )}
        </div>

        {visible.length === 0 ? (
          <div className="featureEmpty"><Inbox size={25} /><p>{items.length === 0 ? "No feedback yet." : "Nothing matches this filter."}</p></div>
        ) : (
          <ul className="stack" style={{ listStyle: "none", padding: 0, margin: "1rem 0 0", gap: ".75rem" }}>
            {visible.map((item) => (
              <li key={item.id} className="card" style={{ boxShadow: "none" }}>
                <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: ".5rem" }}>
                  <div className="row" style={{ gap: ".5rem", flexWrap: "wrap" }}>
                    <span className="badge brand">{item.category}</span>
                    <span className="badge">{item.status === "resolved" ? "Resolved" : "New"}</span>
                    {item.rating > 0 && <Stars value={item.rating} />}
                  </div>
                  <span className="muted" style={{ fontSize: ".8rem" }}>{when(item.createdAt)}</span>
                </div>
                <p style={{ margin: ".6rem 0 .4rem", whiteSpace: "pre-wrap" }}>{item.message}</p>
                {isAdmin && (
                  <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: ".5rem" }}>
                    <span className="muted" style={{ fontSize: ".82rem" }}>{item.name || "Unknown"} · {item.email} · {item.role}</span>
                    <div className="row" style={{ gap: ".4rem" }}>
                      {item.status === "resolved"
                        ? <button className="secondaryBtn btnSm" onClick={() => setStatus(item, "new")}><RotateCcw size={14} /> Reopen</button>
                        : <button className="secondaryBtn btnSm" onClick={() => setStatus(item, "resolved")}><CheckCircle2 size={14} /> Mark resolved</button>}
                      <button className="dangerBtn btnSm" onClick={() => remove(item)} aria-label="Delete feedback"><Trash2 size={14} /></button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

