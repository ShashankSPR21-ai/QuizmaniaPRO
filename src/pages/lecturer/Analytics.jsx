import React from "react";
import { useOutletContext, Link } from "react-router-dom";
import { BarChart3, TriangleAlert } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import styles from "../../components/LecturerDashboard.module.css";

export default function Analytics() {
  const { quizTitle, deckResults, hardest, questionStats, distribution, maxBucket } = useOutletContext();
  return (
    <div className="stack">
      <PageHeader icon={<BarChart3 size={22} />} tone="" title="Live Analytics" subtitle={quizTitle} crumbs={[["/lecturer", "Home"], [null, "Analytics"]]}>
        <span className="badge danger"><span className="liveDot" /> Live</span>
      </PageHeader>
      <div className="card" style={{ borderColor: "var(--border-strong)" }}>
        {deckResults.length === 0 ? (
          <div className="emptyState">
            <BarChart3 size={34} />Analytics appear as soon as students submit this quiz.
            <Link to="/lecturer/publish" className="primaryBtn" style={{ textDecoration: "none", marginTop: ".5rem" }}>Publish the quiz</Link>
          </div>
        ) : (
          <div className={styles.analyticsGrid}>
            <div style={{ display: "grid", gap: "0.65rem" }}>
              {hardest && hardest.pct < 60 && (
                <div className="alert warning"><TriangleAlert size={16} /> Hardest question: Q{hardest.i + 1} — only {hardest.pct}% answered it correctly. Consider revisiting “{hardest.q.topic || "this topic"}”.</div>
              )}
              {questionStats.map(({ q, i, pct, attempts }) => (
                <div key={q.id || i} className={styles.qStat}>
                  <div className={styles.qStatHead}><span>Q{i + 1}. {q.question}</span><span style={{ color: pct === null ? undefined : pct >= 60 ? "var(--success)" : "var(--danger)" }}>{pct === null ? "—" : `${pct}%`}</span></div>
                  <div className="progress" style={{ height: 8 }}><div className={`progressFill ${pct !== null && pct < 60 ? "red" : "green"}`} style={{ width: `${pct ?? 0}%` }} /></div>
                  <small className="muted">{attempts} answer{attempts === 1 ? "" : "s"} recorded</small>
                </div>
              ))}
            </div>
            <div>
              <strong className="small">Score distribution</strong>
              <div className={styles.dist}>
                {distribution.map((c, i) => (
                  <div key={i} className={styles.distCol}>
                    <div className={`${styles.distBar} ${i < 3 ? styles.low : ""} dist-anim`} style={{ height: `${(c / maxBucket) * 100}%`, animationDelay: `${i * 90}ms` }} />
                    <span className={styles.distNum}>{c}</span>
                    <span className={styles.distLbl}>{i * 20}–{i === 4 ? 100 : i * 20 + 19}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
