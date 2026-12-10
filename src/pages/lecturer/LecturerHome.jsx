import React from "react";
import { useOutletContext, Link } from "react-router-dom";
import { Wand2, BookOpen, SlidersHorizontal, BarChart3, Trophy, FileCheck2, Users, Target, Percent, Copy, KeyRound, Lightbulb, ArrowRight, Database } from "lucide-react";
import FeatureCard from "../../components/ui/FeatureCard";
import CountUp from "../../components/ui/CountUp";

export default function LecturerHome() {
  const { stats, questions, isPublished, activeDeck, copyCode, quizTitle, deckResults, hardest } = useOutletContext();
  return (
    <div className="stack">
      <div className="statGrid stagger">
        <div className="statCard"><span className="iconBubble"><FileCheck2 size={18} /></span><div><div className="statValue"><CountUp value={stats.n} /></div><div className="statLabel">Submissions</div></div></div>
        <div className="statCard"><span className="iconBubble sky blue"><Users size={18} /></span><div><div className="statValue"><CountUp value={stats.unique} /></div><div className="statLabel">Students</div></div></div>
        <div className="statCard"><span className="iconBubble sunny"><Target size={18} /></span><div><div className="statValue"><CountUp value={stats.avg} suffix="%" /></div><div className="statLabel">Average score</div></div></div>
        <div className="statCard"><span className="iconBubble mint"><Percent size={18} /></span><div><div className="statValue"><CountUp value={stats.pass} suffix="%" /></div><div className="statLabel">Pass rate</div></div></div>
      </div>

      <div>
        <h3 className="sectionTitle">Your teaching toolkit</h3>
        <div className="featureGrid stagger">
          <FeatureCard to="/lecturer/create" tone="coral" icon={<Wand2 size={26} />} title="Create a Quiz" text="Upload a lecture PDF or paste notes and let AI draft Bloom-tagged questions." cta="Start creating" />
          <FeatureCard to="/lecturer/questions" tone="sky" icon={<BookOpen size={26} />} title="Review Questions" text="Read through every question, answer and explanation before students see it." cta="Review" badge={questions.length ? `${questions.length} Qs` : null} />
          <FeatureCard to="/lecturer/publish" tone="sunny" icon={<SlidersHorizontal size={26} />} title="Publish & Rules" text="Set the code, password, timer, deadline and anti-cheat switches, then go live." cta="Set rules" badge={isPublished ? "Live" : "Draft"} />
          <FeatureCard to="/lecturer/analytics" tone="grape" icon={<BarChart3 size={26} />} title="Live Analytics" text="Spot the hardest questions and see the score distribution as students submit." cta="See analytics" />
          <FeatureCard to="/lecturer/results" tone="mint" icon={<Trophy size={26} />} title="Student Results" text="Sort, filter and export every submission to CSV." cta="Open results" badge={deckResults.length ? `${deckResults.length}` : null} />
          <FeatureCard to="/lecturer/question-bank" tone="pink" icon={<Database size={26} />} title="Question Bank" text="Save reusable questions and drop them into any quiz in one click." cta="Open bank" />
        </div>
      </div>

      <div className="evenGrid">
        <div className="card">
          <div className="cardHead">
            <div className="cardTitle"><span className="iconBubble coral"><KeyRound size={18} /></span>Current quiz</div>
            <Link to="/lecturer/publish" className="linkBtn">Manage <ArrowRight size={14} /></Link>
          </div>
          <div style={{ fontWeight: 600, fontSize: "1.05rem" }}>{quizTitle}</div>
          <p className="cardSub">{questions.length} questions • {isPublished ? "students can join with this code:" : "publish it to get a join code."}</p>
          {isPublished && (
            <div className="row" style={{ marginTop: ".9rem" }}>
              <span className="codeBox">{activeDeck?.joinCode}</span>
              <button className="secondaryBtn btnSm" onClick={copyCode}><Copy size={14} /> Copy</button>
              {activeDeck?.accessPassword && <span className="badge warning">Password protected</span>}
            </div>
          )}
          {hardest && hardest.pct < 60 && <div className="alert warning" style={{ marginTop: "1rem" }}>Hardest question: Q{hardest.i + 1} ({hardest.pct}% correct).</div>}
        </div>
        <div className="card">
          <div className="cardTitle" style={{ marginBottom: "1rem" }}><span className="iconBubble sunny"><Lightbulb size={18} /></span>Quick workflow</div>
          <ol className="stepList">
            <li><span><strong>Create</strong> a quiz from your notes.</span></li>
            <li><span><strong>Review</strong> the questions it generated.</span></li>
            <li><span><strong>Publish</strong> and share the code.</span></li>
            <li><span><strong>Track</strong> results and reteach weak topics.</span></li>
          </ol>
        </div>
      </div>
    </div>
  );
}
