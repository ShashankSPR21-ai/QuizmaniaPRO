import React from "react";
import { useOutletContext, Link } from "react-router-dom";
import { ClipboardList, Trophy } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";

export default function Results() {
  const { myResults, stats, threads = [] } = useOutletContext();
  return (
    <div className="stack">
      <PageHeader icon={<Trophy size={22} />} tone="sky" title="My Results" subtitle={`${stats.n} quiz${stats.n === 1 ? "" : "zes"} taken • average ${stats.avg}% • best ${stats.best}%`} crumbs={[["/student", "Home"], [null, "My Results"]]}>
        <Link to="/student/find" className="primaryBtn" style={{ textDecoration: "none" }}>Take another quiz</Link>
      </PageHeader>
      <div className="card">
        {myResults.length === 0 ? (
          <div className="emptyState"><ClipboardList size={34} />You haven’t submitted any lecture quizzes yet.</div>
        ) : (
          <div className="tableWrap">
            <table className="dataTable">
              <thead><tr><th>Quiz</th><th>Attempt</th><th>Date</th><th>Score</th><th>Result</th><th>Weak topic</th><th>Tab switches</th><th>Feedback</th></tr></thead>
              <tbody>
                {myResults.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 700 }}>{r.deckTitle}</td>
                    <td><span className="badge info">{Number(r.attemptNumber) || 1}{Number(r.maxAttempts) > 0 ? ` of ${r.maxAttempts}` : " · Unlimited"}</span></td>
                    <td>{r.submittedAt ? new Date(r.submittedAt).toLocaleString() : "—"}</td>
                    <td style={{ minWidth: 150 }}>
                      <div className="small" style={{ fontWeight: 700 }}>{r.score}/{r.total} ({r.percentage}%)</div>
                      <div className="progress" style={{ height: 6, marginTop: 4 }}><div className={`progressFill ${r.passed ? "green" : "red"}`} style={{ width: `${r.percentage}%` }} /></div>
                    </td>
                    <td><span className={`badge ${r.passed ? "success" : "warning"}`}>{r.passed ? "Passed" : "Below pass mark"}</span></td>
                    <td>{r.weakTopic || "None"}</td>
                    <td>{r.tabSwitches ?? 0}</td>
                    <td>
                      {(() => {
                        const t = threads.find((x) => x.resultId === r.id);
                        if (t) return <Link to={`/student/messages?t=${t.id}`} className="secondaryBtn btnSm" style={{ textDecoration: "none" }}>{t.studentUnread ? "New reply" : "Open"}</Link>;
                        if (r.lecturerUid) return <Link to={`/student/messages?new=${r.id}`} className="secondaryBtn btnSm" style={{ textDecoration: "none" }}>Give feedback</Link>;
                        return "—";
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
