import React, { useEffect, useMemo, useState } from "react";
import { RotateCw, Layers, CheckCircle2, CalendarClock } from "lucide-react";
import { calculateNextReview, isCardDue } from "../utils/sm2";
import styles from "./FlashcardDeck.module.css";

/**
 * progress: { [cardId]: { repetitions, easeFactor, interval, nextReviewAt } }  (owned by the parent so it can be saved)
 * FIX: ratings used to be computed from the bare card (always repetitions=0), so the SM-2 schedule never advanced.
 */
export default function FlashcardDeck({ deck, examDate, progress = {}, onRateCard }) {
  const [flipped, setFlipped] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [cursor, setCursor] = useState(0);
  // After rating, snap the card back without animating so the next card's answer is never visible mid-flip.
  const [snap, setSnap] = useState(false);
  useEffect(() => {
    if (!snap) return undefined;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setSnap(false)));
    return () => cancelAnimationFrame(id);
  }, [snap]);

  const allCards = useMemo(() => deck.questions || [], [deck.questions]);
  const queue = useMemo(
    () => (showAll ? allCards : allCards.filter((c) => isCardDue(progress[c.id]))),
    [allCards, progress, showAll]
  );
  const dueCount = allCards.filter((c) => isCardDue(progress[c.id])).length;

  if (allCards.length === 0) return <div className="emptyState"><Layers size={34} />This deck has no cards.</div>;

  if (queue.length === 0) {
    const next = allCards.map((c) => progress[c.id]?.nextReviewAt).filter(Boolean).sort()[0];
    return (
      <div className="emptyState">
        <CheckCircle2 size={44} color="var(--success)" />
        <h3>All caught up!</h3>
        <p className="muted small">
          No cards are due right now.{next ? ` Next review: ${new Date(next).toLocaleDateString()}.` : ""}
        </p>
        <button className="secondaryBtn" onClick={() => setShowAll(true)}>Review all {allCards.length} cards anyway</button>
      </div>
    );
  }

  const idx = Math.min(cursor, queue.length - 1);
  const card = queue[idx];
  const p = progress[card.id] || {};

  const handleRate = (quality, label) => {
    const schedule = calculateNextReview(p, quality, examDate);
    onRateCard?.(card.id, label, schedule);
    setSnap(true);
    setFlipped(false);
    // rated cards leave the due queue, so keep the cursor in place; in "review all" mode move forward
    setCursor(showAll ? (idx + 1) % queue.length : 0);
  };

  const previews = {
    Again: calculateNextReview(p, 0, examDate).interval,
    Hard: calculateNextReview(p, 3, examDate).interval,
    Good: calculateNextReview(p, 4, examDate).interval,
    Easy: calculateNextReview(p, 5, examDate).interval,
  };
  const fmt = (d) => (d === 1 ? "1 day" : `${d} days`);

  return (
    <div>
      <div className="rowBetween" style={{ maxWidth: 660, margin: "0 auto 0.8rem" }}>
        <span className="badge info"><CalendarClock size={13} /> {dueCount} due • {allCards.length} total</span>
        <button className="ghostBtn btnSm" onClick={() => { setShowAll((v) => !v); setCursor(0); setFlipped(false); }}>
          {showAll ? "Show due only" : "Review all"}
        </button>
      </div>

      <div className={styles.scene} onClick={() => setFlipped((f) => !f)} role="button" tabIndex={0}
        onKeyDown={(e) => (e.key === " " || e.key === "Enter") && (e.preventDefault(), setFlipped((f) => !f))}>
        <div className={`${styles.card} ${flipped ? styles.flipped : ""} ${snap ? styles.snap : ""}`}>
          <div className={styles.face}>
            <div className="rowBetween">
              <span className="badge brand">Card {idx + 1} / {queue.length}{card.bloomLevel ? ` • ${card.bloomLevel}` : ""}</span>
              <span className="small muted row" style={{ gap: "0.3rem" }}><RotateCw size={14} /> Click to flip</span>
            </div>
            <h3 style={{ textAlign: "center", fontSize: "1.3rem", lineHeight: 1.5 }}>{card.flashcardFront || card.question}</h3>
            <small style={{ color: "var(--text-muted)", textAlign: "right" }}>{card.sourceCitation}</small>
          </div>

          <div className={`${styles.face} ${styles.back}`}>
            <span className="badge success" style={{ alignSelf: "flex-start" }}>Answer & Recall Note</span>
            <p style={{ textAlign: "center", fontSize: "1.08rem", lineHeight: 1.6 }}>{card.flashcardBack || card.explanation}</p>
            <small style={{ color: "var(--text-muted)", textAlign: "center" }}>Rate your memory to schedule the next review</small>
          </div>
        </div>
      </div>

      <div className={styles.ratingBar} style={{ opacity: flipped ? 1 : 0.45, pointerEvents: flipped ? "auto" : "none" }}>
        {[["Again", "--rate-again", 0], ["Hard", "--rate-hard", 3], ["Good", "--rate-good", 4], ["Easy", "--rate-easy", 5]].map(([label, color, q]) => (
          <button key={label} className={styles.rateBtn} style={{ background: `var(${color})` }} onClick={() => handleRate(q, label)}>
            {label}
            <small>{fmt(previews[label])}</small>
          </button>
        ))}
      </div>
      {!flipped && <p className="small muted" style={{ textAlign: "center", marginTop: "0.6rem" }}>Flip the card to reveal the answer, then rate it.</p>}
    </div>
  );
}
