import React, { useState, useEffect, useRef } from "react";
import { X, Send, Sparkles, Bot, User, Trash2, Lightbulb, BookText, HelpCircle } from "lucide-react";
import { askQuizmaniaAssistant } from "../utils/aiService";
import styles from "./AiAssistantDrawer.module.css";

function renderInlineBold(text) {
  return String(text).split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={idx}>{part.slice(2, -2)}</strong>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function FormattedMessage({ content }) {
  const blocks = [];
  let list = [];
  const flush = (k) => {
    if (list.length) {
      blocks.push(<ul key={`ul-${k}`}>{list.map((it, i) => <li key={i}>{renderInlineBold(it)}</li>)}</ul>);
      list = [];
    }
  };
  String(content || "").split("\n").forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return flush(idx);
    if (/^#{1,4}\s+/.test(line)) {
      flush(idx);
      return blocks.push(<h4 key={`h-${idx}`}>{renderInlineBold(line.replace(/^#{1,4}\s+/, ""))}</h4>);
    }
    if (/^(\*|-|•)\s+/.test(line)) return list.push(line.replace(/^(\*|-|•)\s+/, ""));
    flush(idx);
    blocks.push(<p key={`p-${idx}`}>{renderInlineBold(line)}</p>);
  });
  flush("end");
  return <div className={styles.md}>{blocks}</div>;
}

const WELCOME = {
  id: "welcome",
  sender: "ai",
  text: "### J.A.R.V.I.S\nAsk me for a **Socratic hint**, an **option breakdown**, a **notes summary**, or any study question.",
};

const QUICK = [
  { icon: <Lightbulb size={13} />, label: "Give me a hint", text: "Give me a hint without spoiling the answer" },
  { icon: <BookText size={13} />, label: "Summarise notes", text: "Summarise the key points of this quiz topic" },
  { icon: <HelpCircle size={13} />, label: "Study tips", text: "How should I study this topic effectively?" },
];

export default function AiAssistantDrawer({ isOpen, onClose, role = "student", initialPrompt = "", contextData = null }) {
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    if (isOpen && initialPrompt) setInput(initialPrompt);
  }, [isOpen, initialPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSend = async (customText) => {
    const text = String(customText ?? input).trim();
    if (!text || sending) return;
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, sender: "user", text }]);
    if (customText === undefined) setInput("");
    setSending(true);
    try {
      const reply = await askQuizmaniaAssistant({ userQuery: text, contextData, role, history: messages.filter((m) => m.id !== "welcome") });
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, sender: "ai", text: reply }]);
    } catch (err) {
      setMessages((prev) => [...prev, { id: `e-${Date.now()}`, sender: "ai", text: `### Something went wrong\n${err.message}` }]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <aside className={styles.drawer} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="J.A.R.V.I.S assistant">
        <div className={styles.head}>
          <div className={styles.headTitle}><Sparkles size={18} /> J.A.R.V.I.S</div>
          <div className={styles.headBtns}>
            <button className={styles.headBtn} onClick={() => setMessages([WELCOME])} title="Clear chat" aria-label="Clear chat"><Trash2 size={16} /></button>
            <button className={styles.headBtn} onClick={onClose} aria-label="Close AI assistant"><X size={18} /></button>
          </div>
        </div>

        <div className={styles.messages}>
          {messages.map((m) => {
            const isUser = m.sender === "user";
            return (
              <div key={m.id} className={`${styles.bubble} ${isUser ? styles.bubbleUser : styles.bubbleAi}`}>
                <div className={styles.who}>
                  {isUser ? <User size={12} /> : <Bot size={12} />} {isUser ? "You" : "J.A.R.V.I.S"}
                </div>
                {isUser ? <div style={{ fontSize: "0.9rem", lineHeight: 1.45 }}>{m.text}</div> : <FormattedMessage content={m.text} />}
              </div>
            );
          })}
          {sending && <div className={styles.thinking}><i /><i /><i /></div>}
          <div ref={bottomRef} />
        </div>

        <div className={styles.chips}>
          {QUICK.map((q) => (
            <button key={q.label} type="button" className="chip" onClick={() => handleSend(q.text)} disabled={sending}>
              {q.icon} {q.label}
            </button>
          ))}
        </div>

        <form className={styles.form} onSubmit={(e) => { e.preventDefault(); handleSend(); }}>
          <input type="text" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask anything or request a hint..." autoFocus />
          <button type="submit" disabled={sending || !input.trim()} className="primaryBtn" style={{ padding: "0.6rem 0.9rem" }} aria-label="Send">
            <Send size={16} />
          </button>
        </form>
      </aside>
    </div>
  );
}
