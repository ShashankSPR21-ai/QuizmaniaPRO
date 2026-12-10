import React from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  Search, BookOpenCheck, Layers, ClipboardList, Bot, Trophy, TrendingUp, Flame, Lightbulb, ArrowRight, History, CalendarDays,
} from "lucide-react";
import FeatureCard from "../../components/ui/FeatureCard";
import CountUp from "../../components/ui/CountUp";

export default function StudentHome() {
  const { stats, myPracticeDecks, myResults } = useOutletContext();
  const recent = myResults.slice(0, 4);
  const when = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }); };

  return (
    <div className="stack">
      <div className="statGrid stagger">
        <div className="statCard"><span className="iconBubble"><ClipboardList size={18} /></span><div><div className="statValue"><CountUp value={stats.n} /></div><div className="statLabel">Quizzes taken</div></div></div>
        <div className="statCard"><span className="iconBubble sky blue"><TrendingUp size={18} /></span><div><div className="statValue"><CountUp value={stats.avg} suffix="%" /></div><div className="statLabel">Average score</div></div></div>
        <div className="statCard"><span className="iconBubble sunny"><Trophy size={18} /></span><div><div className="statValue"><CountUp value={stats.best} suffix="%" /></div><div className="statLabel">Best score</div></div></div>
        <div className="statCard"><span className="iconBubble mint"><Flame size={18} /></span><div><div className="statValue"><CountUp value={stats.passed} /></div><div className="statLabel">Quizzes passed</div></div></div>
      </div>

      <div>
        <h3 className="sectionTitle">What do you want to do?</h3>
        <div className="featureGrid stagger">
          <FeatureCard to="/student/find" tone="grape" icon={<Search size={26} />} title="Find a Lecture Quiz" text="Enter the class code your lecturer gave you and start a timed, graded quiz." cta="Find quiz" />
          <FeatureCard to="/student/practice" tone="mint" icon={<BookOpenCheck size={26} />} title="Practice Builder" text="Upload your own notes or PDF and get an instant practice quiz with Bloom tags." cta="Build practice" badge={myPracticeDecks.length ? `${myPracticeDecks.length} saved` : null} />
          <FeatureCard to="/student/flashcards" tone="sunny" icon={<Layers size={26} />} title="Flashcards" text="Spaced-repetition (SM-2) cards with Smart Cram that adapts to your exam date." cta="Start reviewing" />
          <FeatureCard to="/student/results" tone="sky" icon={<ClipboardList size={26} />} title="My Results" text="See every score, weak topic and pass mark in one tidy table." cta="View results" badge={myResults.length ? `${myResults.length}` : null} />
          <FeatureCard to="/student/tutor" tone="pink" icon={<Bot size={26} />} title="AI Tutor" text="A Socratic helper that explains your mistakes using only your notes." cta="Meet your tutor" />
          <FeatureCard to="/student/planner" tone="coral" icon={<CalendarDays size={26} />} title="Study Planner" text="Break revision into small tasks with due dates and tick them off as you go." cta="Plan your week" />
        </div>
      </div>

      <div className="evenGrid">
        <div className="card">
          <div className="cardTitle" style={{ marginBottom: "1rem" }}><span className="iconBubble sunny"><Lightbulb size={18} /></span>How Quizmania works</div>
          <ol className="stepList">
            <li><span><strong>Search</strong> for your lecturer's quiz using the class code they gave you.</span></li>
            <li><span><strong>Take</strong> it before the timer runs out.</span></li>
            <li><span><strong>Review</strong> mistakes with flashcards and the AI tutor.</span></li>
          </ol>
          <div className="tipBox" style={{ marginTop: "1rem" }}><Lightbulb size={18} /><span>Tip: set an exam date in Flashcards and Smart Cram will compress your review schedule.</span></div>
        </div>

        <div className="card">
          <div className="cardHead">
            <div className="cardTitle"><span className="iconBubble sky"><History size={18} /></span>Recent results</div>
            {recent.length > 0 && <Link to="/student/results" className="linkBtn">View all <ArrowRight size={14} /></Link>}
          </div>
          {recent.length === 0 ? (
            <div className="featureEmpty">
              <ClipboardList size={26} />
              <p>No quizzes yet. Enter a class code to take your first one.</p>
              <Link to="/student/find" className="primaryBtn btnSm" style={{ textDecoration: "none" }}><Search size={14} /> Find a quiz</Link>
            </div>
          ) : (
            <div className="topicList">
              {recent.map((r) => (
                <div className="topicRow" key={r.id}>
                  <span style={{ display: "grid", gap: ".15rem", minWidth: 0 }}>
                    <strong style={{ color: "var(--text-primary)", fontSize: ".92rem", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.deckTitle}</strong>
                    <small>{when(r.submittedAt)} · Attempt {r.attemptNumber || 1} · {r.score}/{r.total} correct</small>
                  </span>
                  <span className={`badge ${r.passed ? "success" : "warning"}`}>{r.percentage}%</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
