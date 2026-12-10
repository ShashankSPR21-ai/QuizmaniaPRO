import React, { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { useOutletContext } from "react-router-dom";
import { Search, Lock, Unlock, Radio } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";

export default function FindQuiz() {
  const c = useOutletContext();
  const [params] = useSearchParams();
  const autoCode = params.get("code") || "";
  const autoStarted = useRef(false);
  const autoSearchStarted = useRef(false);
  useEffect(() => {
    if (!autoCode || autoStarted.current) return;
    autoStarted.current = true;
    c.setSearchCode(autoCode.toUpperCase());
    // The context handler reads current state; wait one render for the code field to update.
  }, [autoCode, c.setSearchCode]);
  useEffect(() => {
    if (!autoCode || !autoStarted.current || autoSearchStarted.current || c.searchCode !== autoCode.toUpperCase()) return;
    autoSearchStarted.current = true;
    c.handleSearchQuiz({ preventDefault() {} });
  }, [autoCode, c.searchCode, c.handleSearchQuiz]);
  const {
    searchCode, setSearchCode, foundDeck, enteredPassword, setEnteredPassword,
    statusError, handleSearchQuiz, handleUnlockWithPassword, myResults = [],
  } = c;
  const maxAttempts = foundDeck?.rules?.maxAttempts !== undefined
    ? Math.max(0, Number(foundDeck.rules.maxAttempts) || 0)
    : (foundDeck?.rules?.allowMultipleAttempts === false ? 1 : 0);
  const attemptsUsed = foundDeck ? myResults.filter((r) => r.deckId === foundDeck.id).length : 0;
  const attemptsRemaining = maxAttempts === 0 ? null : Math.max(0, maxAttempts - attemptsUsed);

  return (
    <div className="stack">
      <PageHeader icon={<Search size={22} />} tone="" title="Find a Lecture Quiz" subtitle="Enter the class code your lecturer gave you in class." crumbs={[["/student", "Home"], [null, "Find Quiz"]]} />

      <div className="splitGrid">
        <form className="card" onSubmit={handleSearchQuiz}>
          <div className="cardTitle" style={{ marginBottom: "1rem" }}><span className="iconBubble"><Search size={18} /></span>Locate quiz</div>
          <div style={{ display: "grid", gap: ".9rem" }}>
            <label className="formLabel">Class Code
              <input type="text" placeholder="Enter the code from your lecturer" value={searchCode} onChange={(e) => setSearchCode(e.target.value.toUpperCase())} />
            </label>
            <button type="submit" className="primaryBtn"><Search size={16} /> Find Quiz</button>
          </div>
          {statusError && <div className="alert error" style={{ marginTop: "0.9rem" }}>{statusError}</div>}
        </form>

        {foundDeck ? (
          <form className="card" onSubmit={handleUnlockWithPassword} style={{ borderColor: "var(--brand-primary)" }}>
            <div className="cardTitle"><span className="iconBubble sunny"><Lock size={18} /></span>{foundDeck.title}</div>
            <p className="cardSub">Duration <strong>{foundDeck.rules?.timeLimitMins ?? 15} mins</strong> • Pass mark <strong>{foundDeck.rules?.passingScore ?? 60}%</strong></p>
            <p className="cardSub">Attempts used: <strong>{attemptsUsed}</strong> • {maxAttempts === 0 ? <strong>Unlimited attempts</strong> : <>Maximum: <strong>{maxAttempts}</strong> • Remaining: <strong>{attemptsRemaining}</strong></>}</p>
            <div style={{ display: "grid", gap: ".8rem", marginTop: "1rem" }}>
              <label className="formLabel">Quiz Password
                <input type="password" placeholder="Enter quiz password" value={enteredPassword} onChange={(e) => setEnteredPassword(e.target.value)} autoFocus />
              </label>
              <button type="submit" className="primaryBtn"><Unlock size={16} /> Unlock Quiz</button>
            </div>
          </form>
        ) : (
          <div className="card">
            <div className="cardTitle" style={{ marginBottom: ".8rem" }}><span className="iconBubble sunny"><Radio size={18} /></span>Before you start</div>
            <ul className="stepList">
              <li><span>Use the <strong>exact code</strong> your lecturer gave you in class.</span></li>
              <li><span>Some quizzes need a <strong>password</strong> too.</span></li>
              <li><span>Stay on the quiz tab if tab-switch tracking is on.</span></li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
