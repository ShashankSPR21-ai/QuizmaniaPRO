import React from "react";
import { Navigate, useNavigate, useOutletContext } from "react-router-dom";
import {
  BookOpenCheck, ArrowLeft, ListChecks, Timer, ShieldAlert, Trophy, Target, RotateCcw, ClipboardList, Sparkles, CheckCircle2,
} from "lucide-react";
import QuizArena from "../../components/QuizArena";
import QuizFeedbackForm from "../../components/QuizFeedbackForm";
import { isPastDeadline, formatTimer, LETTERS, stripAnswers } from "../../utils/quizHelpers";
import styles from "../../components/StudentDashboard.module.css";

export default function TakeQuiz() {
  const navigate = useNavigate();
  const {
    user, threads, displayName, myResults = [], unlockedDeck, isPracticeSession, sessionQuestions, answers, setAnswers, submittedSummary, secondsLeft,
    tabSwitches, proctorWarning, setProctorWarning, peerHelpGuarded, aiBlocked, revealAnswers, answeredCount,
    confirmSubmit, jumpTo, exitQuiz, beginSession, activeSid, onAskTutor,
  } = useOutletContext();

  // nothing running? send the student to the "Find Quiz" page
  if (!unlockedDeck) return <Navigate to="/student/find" replace />;
  const attemptLimit = Number(unlockedDeck.rules?.maxAttempts ?? (unlockedDeck.rules?.allowMultipleAttempts === false ? 1 : 0));
  const completedBeforeThisSession = myResults.filter((r) => r.deckId === unlockedDeck.id).length;
  const visibleAttemptNumber = Number(submittedSummary?.attemptNumber) || (completedBeforeThisSession + 1);

  if (isPracticeSession) {
    return (
      <div className="stack">
        <div className="rowBetween">
          <h3 className="cardTitle"><span className="iconBubble mint"><BookOpenCheck size={18} /></span>{unlockedDeck.title}<span className="badge info">Self-Practice</span></h3>
          <button className="secondaryBtn" onClick={() => { exitQuiz(); navigate("/student/practice"); }}><ArrowLeft size={16} /> Back</button>
        </div>
        <QuizArena key={unlockedDeck.id} deck={{ ...unlockedDeck, questions: sessionQuestions }} onAskTutor={onAskTutor} />
      </div>
    );
  }

  return (
    <div
      className="stack"
      onCopy={peerHelpGuarded ? (e) => { e.preventDefault(); setProctorWarning("Copying quiz text is disabled during this assessment."); } : undefined}
      onContextMenu={peerHelpGuarded ? (e) => e.preventDefault() : undefined}
      style={{ userSelect: peerHelpGuarded ? "none" : "auto" }}
    >
      <div className={styles.quizBar}>
        <div>
          <div style={{ fontWeight: 600 }}>{unlockedDeck.title}</div>
          <small className="muted">Candidate: <strong>{displayName}</strong> • Pass mark {unlockedDeck.rules?.passingScore ?? 60}% • Attempt {visibleAttemptNumber}{attemptLimit > 0 ? ` of ${attemptLimit}` : " · Unlimited"}</small>
        </div>
        <div className="row">
          {!submittedSummary && <span className="badge brand"><ListChecks size={13} /> {answeredCount}/{sessionQuestions.length} answered</span>}
          {!submittedSummary && secondsLeft !== null && (
            <span className={`${styles.timer} ${secondsLeft <= 60 ? styles.timerWarn : ""}`}><Timer size={17} /> {formatTimer(secondsLeft)}</span>
          )}
        </div>
      </div>

      {proctorWarning && <div className="alert error"><ShieldAlert size={17} /> {proctorWarning} (Tab switches: {tabSwitches})</div>}

      {submittedSummary && (
        <div className={`${styles.resultBox} ${submittedSummary.passed ? styles.resultPass : styles.resultFail}`}>
          {submittedSummary.passed ? <Trophy size={36} color="var(--success)" /> : <Target size={36} color="var(--warning)" />}
          <div className={styles.bigScore}>{submittedSummary.percentage}%</div>
          <h4>{submittedSummary.score}/{submittedSummary.total} correct — {submittedSummary.passed ? "Passed" : "Below pass mark"}</h4>
          <p className="muted small">Submitted by {displayName}. {Number(submittedSummary.maxAttempts) > 0 ? `${Math.max(0, Number(submittedSummary.maxAttempts) - Number(submittedSummary.attemptNumber || 1))} attempt(s) remaining.` : "Unlimited attempts are allowed."}{submittedSummary.weakTopic !== "None" ? ` Weakest topic: ${submittedSummary.weakTopic}.` : ""}</p>
          <div className="row" style={{ justifyContent: "center" }}>
            {(Number(unlockedDeck.rules?.maxAttempts ?? (unlockedDeck.rules?.allowMultipleAttempts === false ? 1 : 0)) === 0 || Number(submittedSummary.maxAttempts) === 0 || Number(submittedSummary.attemptNumber || 1) < Number(submittedSummary.maxAttempts)) && !isPastDeadline(unlockedDeck.rules) && (
              <button className="secondaryBtn" onClick={() => beginSession(unlockedDeck, false, activeSid(), true)}><RotateCcw size={15} /> Re-attempt</button>
            )}
            <button className="primaryBtn" onClick={() => { exitQuiz(); navigate("/student/results"); }}><ClipboardList size={16} /> View My Results</button>
          </div>
        </div>
      )}

      {submittedSummary && submittedSummary.id && (
        <QuizFeedbackForm user={user} threads={threads} questions={sessionQuestions}
          result={{ id: submittedSummary.id, deckId: submittedSummary.deckId, deckTitle: submittedSummary.deckTitle, lecturerUid: submittedSummary.lecturerUid }} />
      )}

      <div className={styles.quizLayout}>
        <div className="stack" style={{ gap: "0.9rem" }}>
          {sessionQuestions.map((q, idx) => {
            const key = q.id || `q-${idx}`;
            const chosen = answers[key];
            return (
              <div key={key} id={`q-card-${idx}`} className={styles.qCard}>
                <div className={styles.qText}><span className={styles.qNum}>{idx + 1}</span>{q.question}</div>
                <div style={{ display: "grid", gap: "0.45rem" }}>
                  {(q.options || []).map((opt, oIdx) => {
                    const right = revealAnswers && opt === q.correctAnswer;
                    const wrong = revealAnswers && chosen === opt && opt !== q.correctAnswer;
                    return (
                      <label key={oIdx} className={`${styles.option} ${chosen === opt && !revealAnswers ? styles.optionChosen : ""} ${right ? styles.optionRight : ""} ${wrong ? styles.optionWrong : ""}`}
                        style={{ cursor: submittedSummary ? "default" : "pointer" }}>
                        <input type="radio" name={key} disabled={Boolean(submittedSummary)} checked={chosen === opt} onChange={() => setAnswers((p) => ({ ...p, [key]: opt }))} />
                        <span><strong>{LETTERS[oIdx] || oIdx + 1}.</strong> {opt} {right ? "✓" : wrong ? "(your answer)" : ""}</span>
                      </label>
                    );
                  })}
                </div>
                {revealAnswers && q.explanation && <div className={styles.explain}><strong>Explanation:</strong> {q.explanation}</div>}
                {!submittedSummary && !aiBlocked && onAskTutor && (
                  <button type="button" className="secondaryBtn btnSm" style={{ marginTop: "0.65rem" }}
                    onClick={() => onAskTutor("Give me a hint for this question without revealing the answer", stripAnswers(q))}>
                    <Sparkles size={14} /> Ask AI Hint
                  </button>
                )}
              </div>
            );
          })}

          {!submittedSummary && (
            <button type="button" className="primaryBtn" onClick={confirmSubmit} style={{ justifySelf: "start", padding: "0.9rem 1.7rem" }}>
              <CheckCircle2 size={17} /> Submit Quiz
            </button>
          )}
        </div>

        <aside className={styles.navPanel}>
          <strong className="small">Question navigator</strong>
          <div className={styles.navGrid}>
            {sessionQuestions.map((q, i) => {
              const k = q.id || `q-${i}`;
              let cls = answers[k] !== undefined ? styles.navDone : "";
              if (revealAnswers) cls = answers[k] === q.correctAnswer ? styles.navRight : styles.navWrong;
              return <button key={k} className={`${styles.navDot} ${cls}`} onClick={() => jumpTo(i)} aria-label={`Go to question ${i + 1}`}>{i + 1}</button>;
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
