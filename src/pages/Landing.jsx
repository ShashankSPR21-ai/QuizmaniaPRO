import React from "react";
import { Link } from "react-router-dom";
import {
  Sparkles, GraduationCap, Presentation, FileText, Brain, Bot, Layers, BarChart3, ShieldCheck, Search, BookOpenCheck, ClipboardList,
  Wand2, SlidersHorizontal, Trophy, ArrowRight, Zap,
} from "lucide-react";
import FeatureCard from "../components/ui/FeatureCard";
import styles from "./Landing.module.css";

const STUDENT_FEATURES = [
  { to: "/login?role=student&mode=register", tone: "grape", icon: <Search size={26} />, title: "Find Lecture Quizzes", text: "Join timed quizzes with a simple code from your lecturer." },
  { to: "/login?role=student&mode=register", tone: "mint", icon: <BookOpenCheck size={26} />, title: "Practice Builder", text: "Turn your own notes or PDFs into instant practice quizzes." },
  { to: "/login?role=student&mode=register", tone: "sunny", icon: <Layers size={26} />, title: "Smart Flashcards", text: "Spaced repetition that adapts to your exam date." },
  { to: "/login?role=student&mode=register", tone: "sky", icon: <ClipboardList size={26} />, title: "Track My Results", text: "Scores, weak topics and progress at a glance." },
];
const LECTURER_FEATURES = [
  { to: "/login?role=lecturer&mode=register", tone: "coral", icon: <Wand2 size={26} />, title: "AI Quiz Creator", text: "PDF in, Bloom-tagged questions out, in seconds." },
  { to: "/login?role=lecturer&mode=register", tone: "sunny", icon: <SlidersHorizontal size={26} />, title: "Rules & Publishing", text: "Codes, passwords, timers, deadlines and anti-cheat switches." },
  { to: "/login?role=lecturer&mode=register", tone: "grape", icon: <BarChart3 size={26} />, title: "Live Analytics", text: "See the hardest questions and score spread in real time." },
  { to: "/login?role=lecturer&mode=register", tone: "mint", icon: <Trophy size={26} />, title: "Results & CSV Export", text: "Sort, filter and export every submission." },
];
const HIGHLIGHTS = [
  { icon: <FileText size={18} />, label: "PDF extraction" },
  { icon: <Brain size={18} />, label: "SM-2 spaced repetition" },
  { icon: <Bot size={18} />, label: "Socratic AI tutor" },
  { icon: <ShieldCheck size={18} />, label: "Google sign-up, verified email" },
];

export default function Landing() {
  return (
    <div className="pageEnter">
      <section className={`container ${styles.hero}`}>
        <div className={styles.heroText}>
          <span className="badge brand"><Sparkles size={14} /> Study smarter, together</span>
          <h1>Turn any lecture PDF into <span className={styles.gradientText}>active mastery</span></h1>
          <p>Quizmania builds Bloom-tagged quizzes, spaced-repetition flashcards and live classroom analytics from your notes. Friendly for students, effortless for lecturers.</p>
          <div className="row">
            <Link to="/login?role=student&mode=register" className="primaryBtn" style={{ textDecoration: "none" }}><GraduationCap size={17} /> I'm a student</Link>
            <Link to="/login?role=lecturer&mode=register" className="secondaryBtn" style={{ textDecoration: "none" }}><Presentation size={17} /> I'm a lecturer</Link>
            <Link to="/login" className="secondaryBtn" style={{ textDecoration: "none" }}>Sign in <ArrowRight size={15} /></Link>
          </div>
          <div className={styles.chips}>
            {HIGHLIGHTS.map((h) => <span key={h.label} className="chip static">{h.icon} {h.label}</span>)}
          </div>
        </div>

        <div className={styles.visual} aria-hidden="true">
          <div className={`${styles.bubble} ${styles.b1}`}><Brain size={30} /></div>
          <div className={`${styles.bubble} ${styles.b2}`}><Layers size={30} /></div>
          <div className={`${styles.bubble} ${styles.b3}`}><Trophy size={30} /></div>
          <div className={styles.mockCard}>
            <div className="row" style={{ gap: ".5rem" }}><span className="badge brand">Understand</span><span className="badge info">Page 2</span></div>
            <strong>Which protocol guarantees ordered, reliable delivery?</strong>
            <div className={styles.mockOpt}>A. UDP</div>
            <div className={`${styles.mockOpt} ${styles.mockRight}`}>B. TCP ✓</div>
            <div className={styles.mockOpt}>C. ICMP</div>
            <div className="progress" style={{ height: 8 }}><div className="progressFill green" style={{ width: "72%" }} /></div>
          </div>
        </div>
      </section>

      <section className={`container ${styles.section}`}>
        <div className={styles.sectionHead}>
          <span className="badge success"><GraduationCap size={13} /> For students</span>
          <h2>Everything you need to revise</h2>
        </div>
        <div className="featureGrid stagger">{STUDENT_FEATURES.map((f) => <FeatureCard key={f.title} {...f} cta="Join as student" />)}</div>
      </section>

      <section className={`container ${styles.section}`}>
        <div className={styles.sectionHead}>
          <span className="badge warning"><Presentation size={13} /> For lecturers</span>
          <h2>Assessment without the admin</h2>
        </div>
        <div className="featureGrid stagger">{LECTURER_FEATURES.map((f) => <FeatureCard key={f.title} {...f} cta="Join as lecturer" />)}</div>
      </section>

      <section className={`container ${styles.section}`}>
        <div className={`card ${styles.steps}`}>
          <div className={styles.sectionHead}><span className="badge info"><Zap size={13} /> How it works</span><h2>Three easy steps</h2></div>
          <div className={styles.stepRow}>
            <div className={styles.step}><span className={styles.stepNum}>1</span><h3>Upload notes</h3><p>Drop a PDF or paste text.</p></div>
            <div className={styles.step}><span className={styles.stepNum}>2</span><h3>Get a quiz</h3><p>AI drafts questions with explanations.</p></div>
            <div className={styles.step}><span className={styles.stepNum}>3</span><h3>Learn &amp; track</h3><p>Quizzes, flashcards and analytics.</p></div>
          </div>
        </div>
      </section>

      <section className={`container ${styles.section}`}>
        <div className={styles.cta}>
          <h2>Ready to give it a go?</h2>
          <p>Create a free account in under a minute.</p>
          <Link to="/login?mode=register" className={`primaryBtn ${styles.ctaBtn}`} style={{ textDecoration: "none" }}>Get started <ArrowRight size={16} /></Link>
        </div>
      </section>

      <footer className="siteFooter">
        <div className="container inner">
          <span>© {new Date().getFullYear()} Quizmania. Learn actively, assess easily.</span>
          <span><Link to="/login">Sign in</Link><Link to="/login?mode=register">Register</Link></span>
        </div>
      </footer>
    </div>
  );
}
