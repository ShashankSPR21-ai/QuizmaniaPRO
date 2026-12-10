import React from "react";
import { useOutletContext } from "react-router-dom";
import { Bot, Sparkles, MessageCircleQuestion, ShieldCheck, BookOpen } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import FeatureCard from "../../components/ui/FeatureCard";

const PROMPTS = [
  "Explain the difference between TCP and UDP like I'm new to networking",
  "Quiz me on the OSI model, one question at a time",
  "Give me a mnemonic for remembering the 7 OSI layers",
  "What study plan would you suggest for 3 days before my exam?",
];

export default function AiTutor() {
  const { onOpenAi, onAskTutor } = useOutletContext();
  return (
    <div className="stack">
      <PageHeader icon={<Bot size={22} />} tone="pink" title="Your AI Tutor" subtitle="Ask anything about your notes. It explains step by step instead of just giving answers." crumbs={[["/student", "Home"], [null, "AI Tutor"]]}>
        <button className="primaryBtn" onClick={() => onOpenAi?.()}><Sparkles size={16} /> Open the tutor</button>
      </PageHeader>

      <div className="featureGrid stagger">
        <FeatureCard to="/student/practice" tone="mint" icon={<BookOpen size={26} />} title="Grounded in your notes" text="Upload notes in the Practice Builder and the tutor uses them as its source." cta="Add notes" />
        <FeatureCard to="/student/find" tone="sunny" icon={<ShieldCheck size={26} />} title="Fair during exams" text="If your lecturer turns the tutor off for a graded quiz, it stays off." cta="Find a quiz" />
      </div>

      <div className="card">
        <div className="cardTitle" style={{ marginBottom: "1rem" }}><span className="iconBubble pink"><MessageCircleQuestion size={18} /></span>Try asking…</div>
        <div className="row">
          {PROMPTS.map((p) => (
            <button key={p} type="button" className="chip" onClick={() => onAskTutor?.(p, null)}><Sparkles size={13} /> {p}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
