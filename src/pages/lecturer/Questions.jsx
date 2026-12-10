import React from "react";
import { useOutletContext, Link } from "react-router-dom";
import { BookOpen, CheckCircle, Presentation, Trash2, SlidersHorizontal, Wand2 } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import styles from "../../components/LecturerDashboard.module.css";

export default function Questions() {
  const { activeDeck, questions, quizTitle, isSample, handleDelete } = useOutletContext();
  return (
    <div className="stack">
      <PageHeader icon={<BookOpen size={22} />} tone="sky" title="Quiz Questions" subtitle={`${quizTitle} • ${questions.length} questions`} crumbs={[["/lecturer", "Home"], [null, "Questions"]]}>
        <Link to="/lecturer/create" className="secondaryBtn" style={{ textDecoration: "none" }}><Wand2 size={15} /> Generate more</Link>
        <Link to="/lecturer/publish" className="primaryBtn" style={{ textDecoration: "none" }}><SlidersHorizontal size={15} /> Publish</Link>
        {activeDeck && !isSample && <button className="dangerBtn btnSm" onClick={handleDelete}><Trash2 size={14} /> Delete quiz</button>}
      </PageHeader>

      {activeDeck?.summary?.length > 0 && (
        <div className="alert info" style={{ display: "block" }}>
          <strong>Key takeaways</strong>
          <ul style={{ margin: "0.3rem 0 0", paddingLeft: "1.1rem", fontWeight: 500 }}>{activeDeck.summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
        </div>
      )}

      <div className="card">
        {questions.length === 0 ? (
          <div className="emptyState">
            <Presentation size={34} />No questions yet. Upload lecture notes or a PDF to generate some.
            <Link to="/lecturer/create" className="primaryBtn" style={{ textDecoration: "none", marginTop: ".5rem" }}><Wand2 size={15} /> Create a quiz</Link>
          </div>
        ) : (
          <div className="stagger" style={{ display: "grid", gap: "0.75rem" }}>
            {questions.map((q, idx) => (
              <div key={q.id || idx} className={styles.qPreview}>
                <div className="row" style={{ marginBottom: "0.35rem" }}>
                  {q.bloomLevel && <span className="badge brand">{q.bloomLevel}</span>}
                  {q.topic && <span className="badge">{q.topic}</span>}
                  {q.sourceCitation && <span className="badge info">{q.sourceCitation}</span>}
                </div>
                <div style={{ fontWeight: 700, marginBottom: "0.35rem" }}>Q{idx + 1}. {q.question}</div>
                {(q.options || []).map((opt, oi) => (
                  <div key={oi} className={`${styles.opt} ${opt === q.correctAnswer ? styles.optRight : ""}`}>
                    {opt === q.correctAnswer ? <CheckCircle size={15} style={{ marginTop: 2, flexShrink: 0 }} /> : <span style={{ width: 15, flexShrink: 0 }} />}
                    <span>{opt}</span>
                  </div>
                ))}
                {q.explanation && <div className="small muted" style={{ marginTop: "0.4rem" }}><strong>Explanation:</strong> {q.explanation}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
