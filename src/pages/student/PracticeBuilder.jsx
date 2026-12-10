import React from "react";
import { useOutletContext } from "react-router-dom";
import { Play, BookOpenCheck, Wand2 } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import NotesStudio from "../../components/NotesStudio";

export default function PracticeBuilder() {
  const { handlePracticeDeckCreated, myPracticeDecks, beginSession, activeSid } = useOutletContext();
  return (
    <div className="stack">
      <PageHeader icon={<Wand2 size={22} />} tone="mint" title="Practice Builder" subtitle="Turn your own notes or a PDF into a quiz in seconds." crumbs={[["/student", "Home"], [null, "Practice Builder"]]} />
      <NotesStudio role="student" onDeckCreated={handlePracticeDeckCreated} />
      <div className="card">
        <div className="cardTitle"><span className="iconBubble blue"><Play size={17} /></span>Saved Practice Quizzes</div>
        {myPracticeDecks.length === 0 ? (
          <div className="emptyState"><BookOpenCheck size={34} />Generate a quiz above and it will appear here for this session.</div>
        ) : (
          <div className="row" style={{ marginTop: "0.9rem" }}>
            {myPracticeDecks.map((pd) => (
              <button key={pd.id} type="button" className="secondaryBtn" onClick={() => beginSession(pd, true, activeSid())}><Play size={14} /> {pd.title}</button>
            ))}
          </div>
        )}
        <p className="cardSub" style={{ marginTop: "0.8rem" }}>Practice decks live on this device only and are cleared when you refresh the page.</p>
      </div>
    </div>
  );
}
