import React from "react";
import { useOutletContext, Link } from "react-router-dom";
import { Layers } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import FlashcardDeck from "../../components/FlashcardDeck";
import styles from "../../components/StudentDashboard.module.css";

export default function Flashcards() {
  const { flashDecks, flashDeck, flashDeckId, setFlashDeckId, flashProgress, examDate, setExamDate, saveFlash, handleRateCard } = useOutletContext();
  return (
    <div className="stack">
      <PageHeader icon={<Layers size={22} />} tone="sunny" title="Spaced-Repetition Flashcards" subtitle="SM-2 schedules each card. Set an exam date and Smart Cram compresses the intervals." crumbs={[["/student", "Home"], [null, "Flashcards"]]} />
      <div className="card">
        {flashDecks.length === 0 ? (
          <div className="emptyState">
            <Layers size={34} />Flashcards unlock for your practice decks and for lecture quizzes you have already submitted.
            <Link to="/student/practice" className="primaryBtn" style={{ textDecoration: "none", marginTop: ".5rem" }}>Build a practice deck</Link>
          </div>
        ) : (
          <>
            <div className={styles.locateGrid} style={{ marginBottom: "1.2rem" }}>
              <label className="formLabel">Deck
                <select value={flashDeckId} onChange={(e) => setFlashDeckId(e.target.value)}>
                  <option value="">Select a deck…</option>
                  {flashDecks.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
                </select>
              </label>
              <label className="formLabel">Exam date (optional)
                <input type="date" value={examDate} onChange={(e) => { setExamDate(e.target.value); if (flashDeckId) saveFlash(flashProgress, e.target.value); }} />
              </label>
            </div>
            {flashDeck ? <FlashcardDeck key={flashDeck.id} deck={flashDeck} examDate={examDate} progress={flashProgress} onRateCard={handleRateCard} /> : <div className="emptyState muted">Pick a deck to start reviewing.</div>}
          </>
        )}
      </div>
    </div>
  );
}
