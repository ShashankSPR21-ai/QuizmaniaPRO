import React from "react";
import { useOutletContext } from "react-router-dom";
import { SlidersHorizontal, KeyRound, Lock, Copy, Send, RefreshCw, EyeOff, Sparkles, Download } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import styles from "../../components/LecturerDashboard.module.css";

const SWITCHES = [
  ["disableAi", "Hide AI Assistant during quiz"],
  ["preventPeerHelp", "Prevent student-to-student help"],
  ["shuffleQuestions", "Shuffle question order"],
  ["showAnswersAfterSubmit", "Show answers & explanations after submit"],
];

export default function PublishRules() {
  const {
    activeDeck, questions, isPublished, joinCode, setJoinCode, accessPassword, setAccessPassword, timeLimitMins, setTimeLimitMins,
    passingScore, setPassingScore, maxAttempts, setMaxAttempts, deadlineAt, setDeadlineAt, flags, setFlags, generateJoinCode, copyCode, handlePublish, handleUnpublish,
  } = useOutletContext();
  const quizLink = activeDeck?.joinCode ? `${window.location.origin}/join?code=${encodeURIComponent(activeDeck.joinCode)}` : "";
  const qrImageUrl = quizLink ? `https://api.qrserver.com/v1/create-qr-code/?size=420x420&format=png&data=${encodeURIComponent(quizLink)}` : "";
  const downloadQuizQr = async () => {
    if (!qrImageUrl) return;
    // Open a fallback tab during the user gesture so popup blockers do not
    // prevent access to the image if the QR provider disallows cross-origin fetch.
    const fallbackTab = window.open("about:blank", "_blank");
    try {
      const response = await fetch(qrImageUrl);
      if (!response.ok) throw new Error("QR image could not be downloaded");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `quiz-${activeDeck?.joinCode || "share"}-qr.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      if (fallbackTab && !fallbackTab.closed) fallbackTab.close();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      if (fallbackTab && !fallbackTab.closed) fallbackTab.location.href = qrImageUrl;
      else window.location.href = qrImageUrl;
      window.alert("The QR image opened. Use your browser's Save image option to download it.");
    }
  };

  return (
    <div className="stack">
      <PageHeader icon={<SlidersHorizontal size={22} />} tone="sunny" title="Publish & Rules" subtitle="Decide who can join, how long they get and which safeguards are on." crumbs={[["/lecturer", "Home"], [null, "Publish & Rules"]]}>
        {isPublished && <button className="secondaryBtn" onClick={handleUnpublish}><EyeOff size={16} /> Unpublish</button>}
        <button className="primaryBtn" onClick={handlePublish} disabled={!activeDeck || questions.length === 0}>
          {isPublished ? <><RefreshCw size={16} /> Update & Republish</> : <><Send size={16} /> Publish Quiz</>}
        </button>
      </PageHeader>

      {isPublished && (
        <div className="alert success"><KeyRound size={16} /> Live with code <strong>{activeDeck?.joinCode}</strong>{activeDeck?.accessPassword ? " • Password protected" : " • Open access"}</div>
      )}

      {isPublished && activeDeck?.joinCode && (
        <div className="card" style={{display:"flex",gap:"1.2rem",alignItems:"center",flexWrap:"wrap"}}>
          <div style={{flex:"1 1 260px"}}>
            <div className="cardTitle"><span className="iconBubble mint"><Lock size={18}/></span>Share quiz with students</div>
            <p className="cardSub">Students open this link, sign in to Quizmania and are taken to this quiz automatically. If you set a quiz password, they will still need it.</p>
            <div className="row" style={{flexWrap:"wrap"}}>
              <button type="button" className="secondaryBtn btnSm" onClick={()=>{navigator.clipboard?.writeText(quizLink).then(()=>window.alert("Quiz link copied.")).catch(()=>window.prompt("Copy this quiz link",quizLink));}}><Copy size={14}/> Copy quiz link</button>
              <a className="secondaryBtn btnSm" style={{textDecoration:"none"}} href={quizLink} target="_blank" rel="noreferrer">Open link</a>
            </div>
          </div>
          <div style={{textAlign:"center"}}>
            <img alt="QR code for this quiz" width="168" height="168" loading="lazy" style={{borderRadius:12,border:"1px solid var(--border)",padding:6,background:"white",display:"block"}} src={qrImageUrl}/>
            <small className="muted" style={{display:"block",margin:".4rem 0"}}>Scan to open quiz</small>
            <button type="button" className="secondaryBtn btnSm" onClick={downloadQuizQr}><Download size={14}/> Download QR</button>
          </div>
        </div>
      )}

      <div className="panelGrid">
        <div className="card">
          <div className="cardTitle" style={{ marginBottom: "1rem" }}><span className="iconBubble sunny"><KeyRound size={18} /></span>Access</div>
          <div style={{ display: "grid", gap: ".9rem" }}>
            <label className="formLabel">Quiz Code
              <div className="row" style={{ flexWrap: "nowrap", gap: "0.35rem" }}>
                <input type="text" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} />
                <button type="button" className="secondaryBtn btnSm" onClick={() => setJoinCode(generateJoinCode())}><Sparkles size={13} /> New</button>
                <button type="button" className="secondaryBtn btnSm" onClick={copyCode} aria-label="Copy code"><Copy size={14} /></button>
              </div>
            </label>
            <label className="formLabel"><span className="row" style={{ gap: 4 }}><Lock size={12} /> Quiz Password</span>
              <input type="text" placeholder="Optional password" value={accessPassword} onChange={(e) => setAccessPassword(e.target.value)} />
            </label>
          </div>
        </div>

        <div className="card">
          <div className="cardTitle" style={{ marginBottom: "1rem" }}><span className="iconBubble blue"><SlidersHorizontal size={18} /></span>Timing & grading</div>
          <div style={{ display: "grid", gap: ".9rem" }}>
            <label className="formLabel">Time Limit (minutes)
              <input type="number" min={1} max={180} value={timeLimitMins} onChange={(e) => setTimeLimitMins(e.target.value)} />
            </label>
            <label className="formLabel">Pass Mark (%)
              <input type="number" min={0} max={100} value={passingScore} onChange={(e) => setPassingScore(e.target.value)} />
            </label>
            <label className="formLabel">Maximum Attempts
              <input type="number" min={0} max={50} step={1} value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} />
              <small className="muted">Enter 1–50 attempts. Enter 0 for unlimited attempts.</small>
            </label>
            <label className="formLabel">Submission Deadline
              <input type="datetime-local" value={deadlineAt} onChange={(e) => setDeadlineAt(e.target.value)} />
            </label>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="cardTitle" style={{ marginBottom: "1rem" }}><span className="iconBubble coral"><Lock size={18} /></span>Safeguards & options</div>
        <div className={styles.switchCol}>
          {SWITCHES.map(([k, label]) => (
            <label key={k} className="switchRow">
              <span>{label}</span>
              <span className="switch"><input type="checkbox" checked={Boolean(flags[k])} onChange={(e) => setFlags((f) => ({ ...f, [k]: e.target.checked }))} /><span /></span>
            </label>
          ))}
        </div>
        <p className="cardSub" style={{ marginTop: "0.9rem" }}>Changes apply when you click <strong>Publish</strong> / <strong>Update & Republish</strong>. The attempt limit counts submitted quizzes for each student.</p>
      </div>
    </div>
  );
}
