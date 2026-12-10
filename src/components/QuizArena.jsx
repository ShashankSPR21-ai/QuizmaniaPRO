import React, { useState } from "react";
import { CheckCircle2, XCircle, Bot, Volume2, RotateCcw, ChevronRight, Flag, Zap, Trophy } from "lucide-react";
import styles from "./QuizArena.module.css";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

// One-question-at-a-time mode with instant feedback. Now actually used for self-practice sessions
// (this component existed before but was never rendered anywhere).
export default function QuizArena({ deck, onAskTutor, onCompleteQuiz }) {
  const [index, setIndex] = useState(0);
  const [instant, setInstant] = useState(true);
  const [answers, setAnswers] = useState({});
  const [finished, setFinished] = useState(false);

  const questions = deck.questions || [];
  const current = questions[index];
  if (!current) return <div className="emptyState">This quiz has no questions.</div>;

  const qKey = current.id || `q-${index}`;
  const selected = answers[qKey] ?? null;
  const showFeedback = selected !== null && instant;
  const keyOf = (q, i) => q.id || `q-${i}`;
  const score = () => questions.filter((q, i) => answers[keyOf(q, i)] === q.correctAnswer).length;

  const speak = (text) => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    }
  };

  const choose = (opt) => {
    if (showFeedback) return; // locked once feedback is visible
    setAnswers((prev) => ({ ...prev, [qKey]: opt }));
  };

  const next = () => {
    if (index + 1 < questions.length) return setIndex(index + 1);
    const weakTopics = questions.filter((q, i) => answers[keyOf(q, i)] !== q.correctAnswer).map((q) => q.topic).filter(Boolean);
    setFinished(true);
    onCompleteQuiz?.({ score: score(), total: questions.length, weakTopics });
  };

  if (finished) {
    const s = score();
    const pct = Math.round((s / questions.length) * 100);
    const missed = questions.filter((q, i) => answers[keyOf(q, i)] !== q.correctAnswer);
    return (
      <div className={styles.arena} style={{ textAlign: "center" }}>
        <Trophy size={30} color="var(--warning)" style={{ margin: "0 auto" }} />
        <h3>Practice Complete: {deck.title}</h3>
        <div className={styles.scoreRing} style={{ "--pct": pct, "--ring": pct >= 60 ? "var(--success)" : "var(--warning)" }}><span>{pct}%</span></div>
        <p className="muted">You got <strong>{s}</strong> of <strong>{questions.length}</strong> correct.</p>
        {missed.length > 0 && (
          <div style={{ textAlign: "left" }}>
            <strong className="small">Review these topics:</strong>
            <div className="row" style={{ marginTop: "0.4rem" }}>
              {[...new Set(missed.map((q) => q.topic).filter(Boolean))].map((t) => <span key={t} className="badge warning">{t}</span>)}
            </div>
          </div>
        )}
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="primaryBtn" onClick={() => { setIndex(0); setAnswers({}); setFinished(false); }}>
            <RotateCcw size={16} /> Retake Practice
          </button>
        </div>
      </div>
    );
  }

  const pct = Math.round(((index + (selected ? 1 : 0)) / questions.length) * 100);

  return (
    <div className={styles.arena}>
      <div className="progress"><div className="progressFill" style={{ width: `${pct}%` }} /></div>

      <div className={styles.topBar}>
        <div className="row">
          {current.bloomLevel && <span className="badge brand">Bloom: {current.bloomLevel}</span>}
          {current.sourceCitation && <span className="badge">Source: {current.sourceCitation}</span>}
        </div>
        <div className="row">
          <button className={`chip ${instant ? "active" : ""}`} onClick={() => setInstant((v) => !v)} title="Show the answer right after each question">
            <Zap size={14} /> Instant feedback {instant ? "on" : "off"}
          </button>
          <button className="secondaryBtn btnSm" onClick={() => speak(current.question)} title="Read aloud" aria-label="Read question aloud"><Volume2 size={15} /></button>
        </div>
      </div>

      <div>
        <small style={{ color: "var(--text-muted)" }}>Question {index + 1} of {questions.length}{current.topic ? ` • ${current.topic}` : ""}</small>
        <h3 style={{ marginTop: "0.35rem", lineHeight: 1.45 }}>{current.question}</h3>
      </div>

      <div style={{ display: "grid", gap: "0.65rem" }}>
        {(current.options || []).map((opt, i) => {
          let cls = "";
          if (showFeedback) {
            if (opt === current.correctAnswer) cls = styles.optionCorrect;
            else if (opt === selected) cls = styles.optionWrong;
          } else if (selected === opt) cls = styles.optionSelected;
          return (
            <button key={i} className={`${styles.optionBtn} ${cls}`} onClick={() => choose(opt)} disabled={showFeedback && opt !== selected && opt !== current.correctAnswer}>
              <span className={styles.optLetter}>{LETTERS[i] || i + 1}</span>
              <span>{opt}</span>
            </button>
          );
        })}
      </div>

      {showFeedback && (
        <div className={styles.explanationBox}>
          <div className="row" style={{ fontWeight: 700, marginBottom: "0.35rem" }}>
            {selected === current.correctAnswer
              ? <><CheckCircle2 size={17} color="var(--success)" /> Correct!</>
              : <><XCircle size={17} color="var(--danger)" /> Needs review — correct answer: {current.correctAnswer}</>}
          </div>
          <p>{current.explanation}</p>
          {onAskTutor && (
            <button className="secondaryBtn btnSm" style={{ marginTop: "0.75rem" }}
              onClick={() => onAskTutor(`Explain why my choice "${selected}" was ${selected === current.correctAnswer ? "correct" : "incorrect"} for: "${current.question}"`, current)}>
              <Bot size={15} /> Explain with AI
            </button>
          )}
        </div>
      )}

      <div className="rowBetween">
        <button className="ghostBtn" onClick={() => setIndex(Math.max(0, index - 1))} disabled={index === 0}>Previous</button>
        <button className="primaryBtn" onClick={next} disabled={selected === null}>
          {index + 1 === questions.length ? <><Flag size={16} /> Finish</> : <>Next <ChevronRight size={16} /></>}
        </button>
      </div>
    </div>
  );
}
