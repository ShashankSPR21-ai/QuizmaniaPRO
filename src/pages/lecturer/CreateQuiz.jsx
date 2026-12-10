import React from "react";
import { useOutletContext } from "react-router-dom";
import { Wand2, Lightbulb } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import NotesStudio from "../../components/NotesStudio";

export default function CreateQuiz() {
  const { handleDeckGenerated } = useOutletContext();
  return (
    <div className="stack">
      <PageHeader icon={<Wand2 size={22} />} tone="coral" title="Create a Quiz" subtitle="Upload a PDF or paste lecture notes. You will review the questions next." crumbs={[["/lecturer", "Home"], [null, "Create Quiz"]]} />
      <div className="tipBox"><Lightbulb size={18} /><span>Pick a page range for long PDFs: shorter, focused chunks usually give sharper questions.</span></div>
      <NotesStudio role="lecturer" onDeckCreated={handleDeckGenerated} />
    </div>
  );
}
