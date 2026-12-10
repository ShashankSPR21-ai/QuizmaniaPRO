import React from "react";
import { useOutletContext } from "react-router-dom";
import { Trophy, Inbox, Download, ArrowUpDown, TriangleAlert } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import styles from "../../components/LecturerDashboard.module.css";

function SortHeader({ k, sort, onSort, children }) {
  return (
    <th className="sortable" onClick={() => onSort(k)}>
      <span className="row" style={{ gap: 4, flexWrap: "nowrap" }}>{children} <ArrowUpDown size={12} opacity={sort.key === k ? 1 : 0.4} /></span>
    </th>
  );
}

export default function StudentResults() {
  const { quizTitle, activeDeck, isPublished, filtered, filter, setFilter, sort, toggleSort, exportCsv } = useOutletContext();

  return (
    <div className="stack">
      <PageHeader icon={<Trophy size={22} />} tone="mint" title="Student Results" subtitle={quizTitle} crumbs={[["/lecturer", "Home"], [null, "Results"]]}>
        <input type="text" placeholder="Filter by name or email" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: 240, maxWidth: "100%" }} />
        <button className="primaryBtn" onClick={exportCsv}><Download size={16} /> Export CSV</button>
      </PageHeader>

      <div className="card">
        {filtered.length === 0 ? (
          <div className="emptyState">
            <Inbox size={34} />
            <div>No submissions yet for <strong>{quizTitle}</strong>.</div>
            {isPublished && <div className="small">Tell your students code <span className={styles.codeBox}>{activeDeck?.joinCode}</span>{activeDeck?.accessPassword ? " and the access password" : ""} in class — they search for the quiz manually.</div>}
          </div>
        ) : (
          <div className="tableWrap">
            <table className="dataTable">
              <thead>
                <tr><th>#</th><SortHeader k="studentName" sort={sort} onSort={toggleSort}>Student</SortHeader><SortHeader k="studentId" sort={sort} onSort={toggleSort}>Email</SortHeader><SortHeader k="percentage" sort={sort} onSort={toggleSort}>Score</SortHeader><th>Attempt</th><th>Status</th><SortHeader k="tabSwitches" sort={sort} onSort={toggleSort}>Tab switches</SortHeader><th>Weak topic</th><SortHeader k="submittedAt" sort={sort} onSort={toggleSort}>Submitted</SortHeader></tr>
              </thead>
              <tbody>
                {filtered.map((r, idx) => (
                  <tr key={r.id || idx}>
                    <td><span className={`rankMedal ${sort.key === "percentage" && sort.dir === "desc" ? ["rank1", "rank2", "rank3"][idx] || "" : ""}`}>{idx + 1}</span></td>
                    <td style={{ fontWeight: 700 }}>{r.studentName}</td>
                    <td>{r.studentId}</td>
                    <td style={{ minWidth: 150 }}>
                      <div className="small" style={{ fontWeight: 700 }}>{r.score}/{r.total} ({r.percentage}%)</div>
                      <div className="progress" style={{ height: 6, marginTop: 4 }}><div className={`progressFill ${r.passed ? "green" : "red"}`} style={{ width: `${r.percentage}%` }} /></div>
                    </td>
                    <td><span className="badge info">{Number(r.attemptNumber) || 1}{Number(r.maxAttempts) > 0 ? ` of ${r.maxAttempts}` : " · Unlimited"}</span></td>
                    <td><span className={`badge ${r.passed ? "success" : "danger"}`}>{r.passed ? "Passed" : "Below pass mark"}</span></td>
                    <td>{(r.tabSwitches ?? 0) > 0 ? <span className="badge warning"><TriangleAlert size={11} /> {r.tabSwitches}</span> : 0}</td>
                    <td>{r.weakTopic || "None"}</td>
                    <td className="small muted">{r.submittedAt ? new Date(r.submittedAt).toLocaleString() : "—"}</td>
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
