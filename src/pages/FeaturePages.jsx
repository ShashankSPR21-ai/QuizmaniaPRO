import React, { useEffect, useMemo, useState } from "react";
import { useOutletContext, useNavigate, useLocation } from "react-router-dom";
import {
  addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query,
  setDoc, updateDoc, where,
} from "firebase/firestore";
import { db } from "../firebase/config";
import { useToast } from "../components/ui/Toast";
import PageHeader from "../components/ui/PageHeader";
import {
  Activity, AlertTriangle, BookOpen, CalendarDays, Check, CheckCircle2,
  Crown, Plus, Save, Search, ShieldCheck, Trash2, X,
} from "lucide-react";

const dateLabel = (value) => {
  if (!value) return "No date";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "No date" : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};
const Panel = ({ title, description, action, children }) => <section className="card featurePanel"><div className="featurePanelHead"><div><h2>{title}</h2>{description && <p className="muted">{description}</p>}</div>{action}</div>{children}</section>;
const Empty = ({ children }) => <div className="featureEmpty"><BookOpen size={25}/><p>{children}</p></div>;

export function StudentPerformance() {
  const { submissions = [], decks = [] } = useOutletContext();
  const attempts = submissions.filter((s) => !s.isPractice);
  const average = attempts.length ? Math.round(attempts.reduce((sum, item) => sum + Number(item.percentage || 0), 0) / attempts.length) : 0;
  const passed = attempts.filter((s) => s.passed).length;
  const topicMap = {};
  attempts.forEach((s) => { if (s.weakTopic && s.weakTopic !== "None") topicMap[s.weakTopic] = (topicMap[s.weakTopic] || 0) + 1; });
  const weakTopics = Object.entries(topicMap).sort((a,b) => b[1]-a[1]).slice(0,5);
  const latest = [...attempts].sort((a,b) => new Date(b.submittedAt || 0)-new Date(a.submittedAt || 0)).slice(0,8).reverse();
  return <div className="stack featurePage"><PageHeader icon={<Activity size={22}/>} tone="sky" crumbs={[[null,"Student"],[null,"Insights"]]} title="Performance overview" subtitle="Track your progress and find the topics that need more practice."/>
    <div className="featureStats"><div className="statCard"><span>Quizzes completed</span><strong>{attempts.length}</strong><small>Graded attempts</small></div><div className="statCard"><span>Average score</span><strong>{average}%</strong><small>Across completed quizzes</small></div><div className="statCard"><span>Pass rate</span><strong>{attempts.length ? Math.round(passed/attempts.length*100) : 0}%</strong><small>{passed} passed</small></div><div className="statCard"><span>Available quizzes</span><strong>{decks.filter(d=>d.published).length}</strong><small>Ready to attempt</small></div></div>
    <div className="splitGrid"><Panel title="Recent score trend" description="Your latest eight graded attempts.">{latest.length ? <div className="scoreBars">{latest.map((s,i)=><div className="scoreBarItem" key={s.id || i}><div className="scoreBarTrack"><span style={{height:`${Math.max(4,Number(s.percentage||0))}%`}}/></div><b>{Number(s.percentage||0)}%</b><small title={s.deckTitle}>{(s.deckTitle||"Quiz").slice(0,13)}</small></div>)}</div> : <Empty>Complete a quiz to see your score trend.</Empty>}</Panel>
    <Panel title="Topics to revisit" description="Topics most often associated with incorrect answers.">{weakTopics.length ? <div className="topicList">{weakTopics.map(([topic,count])=><div className="topicRow" key={topic}><span>{topic}</span><strong>{count} {count===1?"attempt":"attempts"}</strong></div>)}</div> : <Empty>No weak topics identified yet. Keep practising!</Empty>}</Panel></div>
    <Panel title="Recent attempts">{attempts.length ? <div className="responsiveTable"><table className="dataTable"><thead><tr><th>Quiz</th><th>Date</th><th>Score</th><th>Status</th></tr></thead><tbody>{[...attempts].sort((a,b)=>new Date(b.submittedAt||0)-new Date(a.submittedAt||0)).slice(0,10).map((s,i)=><tr key={s.id||i}><td>{s.deckTitle||"Quiz"}</td><td>{dateLabel(s.submittedAt)}</td><td>{s.score}/{s.total} ({s.percentage}%)</td><td><span className={`badge ${s.passed?"success":"warning"}`}>{s.passed?"Passed":"Needs practice"}</span></td></tr>)}</tbody></table></div> : <Empty>Your completed quiz history will appear here.</Empty>}</Panel>
  </div>;
}

export function MistakeNotebook() {
  const { submissions = [], decks = [] } = useOutletContext();
  const [filter,setFilter] = useState("");
  const mistakes = useMemo(()=>{
    const rows=[];
    submissions.filter(s=>!s.isPractice).forEach((s)=>{
      const deck=decks.find(d=>d.id===s.deckId);
      (deck?.questions||[]).forEach((q,index)=>{
        const key=q.id||`q-${index}`;
        const chosen=s.answers?.[key];
        if(chosen !== q.correctAnswer) rows.push({id:`${s.id||s.submittedAt}-${key}`,question:q.question,topic:q.topic||"General",chosen:chosen||"Not answered",correct:q.correctAnswer,explanation:q.explanation||"Review this concept in your lecture notes.",quiz:s.deckTitle||deck?.title||"Quiz",date:s.submittedAt});
      });
    });
    return rows.reverse();
  },[submissions,decks]);
  const shown=mistakes.filter(m=>`${m.question} ${m.topic} ${m.quiz}`.toLowerCase().includes(filter.toLowerCase()));
  return <div className="stack featurePage"><PageHeader icon={<AlertTriangle size={22}/>} tone="coral" crumbs={[[null,"Student"],[null,"Revision"]]} title="Mistake notebook" subtitle="Turn incorrect answers into your next revision session."><span className="badge warning">{mistakes.length} saved mistakes</span></PageHeader>
    <div className="fieldWithIcon"><Search size={17}/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Search mistakes, topics or quizzes"/></div>
    {shown.length ? <div className="mistakeGrid">{shown.map(m=><article className="card mistakeCard" key={m.id}><div className="mistakeMeta"><span className="badge">{m.topic}</span><small>{m.quiz} · {dateLabel(m.date)}</small></div><h3>{m.question}</h3><p className="wrongAnswer"><b>Your answer:</b> {m.chosen}</p><p className="rightAnswer"><b>Correct answer:</b> {m.correct||"Not available"}</p><p className="muted">{m.explanation}</p></article>)}</div> : <Empty>{mistakes.length ? "No matching mistakes." : "Your incorrect answers will automatically appear here after graded quizzes."}</Empty>}
  </div>;
}

export function StudyPlanner() {
  const { user } = useOutletContext();
  const { notify } = useToast();
  const [tasks,setTasks]=useState([]); const [title,setTitle]=useState(""); const [subject,setSubject]=useState(""); const [dueAt,setDueAt]=useState("");
  useEffect(()=>{if(!user?.uid)return;return onSnapshot(query(collection(db,"users",user.uid,"study_tasks"),orderBy("createdAt","desc")),snap=>setTasks(snap.docs.map(d=>({id:d.id,...d.data()}))),()=>notify("Could not load your study plan.","warning"));},[user?.uid,notify]);
  const addTask=async(e)=>{e.preventDefault();if(!title.trim())return;try{await addDoc(collection(db,"users",user.uid,"study_tasks"),{title:title.trim(),subject:subject.trim()||"General",dueAt,done:false,createdAt:Date.now()});setTitle("");setSubject("");setDueAt("");notify("Study task added.","success");}catch(err){notify(`Could not save task: ${err.message}`,"error");}};
  const toggle=async task=>{try{await updateDoc(doc(db,"users",user.uid,"study_tasks",task.id),{done:!task.done});}catch(err){notify(err.message,"error");}};
  const remove=async task=>{try{await deleteDoc(doc(db,"users",user.uid,"study_tasks",task.id));}catch(err){notify(err.message,"error");}};
  return <div className="stack featurePage"><PageHeader icon={<CalendarDays size={22}/>} tone="mint" crumbs={[[null,"Student"],[null,"Planning"]]} title="Study planner" subtitle="Plan revision sessions and keep track of your next study goals."/>
    <Panel title="Add a study task" description="Create a small, achievable revision goal."><form className="plannerForm" onSubmit={addTask}><label>Task<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Revise OSI model" required/></label><label>Subject / topic<input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="Computer Networks"/></label><label>Due date<input type="date" value={dueAt} onChange={e=>setDueAt(e.target.value)}/></label><button className="primaryBtn" type="submit"><Plus size={16}/> Add task</button></form></Panel>
    <Panel title={`Your plan (${tasks.filter(t=>!t.done).length} remaining)`}>{tasks.length ? <div className="taskList">{tasks.map(t=><div className={`taskRow ${t.done?"isDone":""}`} key={t.id}><button className="taskCheck" onClick={()=>toggle(t)} aria-label={t.done?"Mark incomplete":"Mark complete"}>{t.done?<Check size={17}/>:null}</button><div className="taskText"><strong>{t.title}</strong><small>{t.subject} · Due {dateLabel(t.dueAt)}</small></div><button className="iconAction dangerText" onClick={()=>remove(t)} aria-label="Delete task"><Trash2 size={16}/></button></div>)}</div>:<Empty>No tasks yet. Add your first revision goal above.</Empty>}</Panel>
  </div>;
}

export function QuestionBank() {
  const { user, activeDeck, handleDeckGenerated } = useOutletContext(); const {notify}=useToast();
  const [items,setItems]=useState([]); const [question,setQuestion]=useState(""); const [topic,setTopic]=useState(""); const [options,setOptions]=useState(["","","",""]); const [answer,setAnswer]=useState(""); const [search,setSearch]=useState("");
  useEffect(()=>{if(!user?.uid)return;return onSnapshot(query(collection(db,"question_bank"),where("ownerUid","==",user.uid)),snap=>setItems(snap.docs.map(d=>({id:d.id,...d.data()}))),err=>notify(`Question bank: ${err.message}`,"warning"));},[user?.uid,notify]);
  const save=async(e)=>{e.preventDefault();if(!question.trim()||options.some(x=>!x.trim())||!options.includes(answer))return notify("Enter a question, four options and select the correct answer.","warning");try{await addDoc(collection(db,"question_bank"),{ownerUid:user.uid,question:question.trim(),topic:topic.trim()||"General",options,correctAnswer:answer,createdAt:Date.now()});setQuestion("");setTopic("");setOptions(["","","",""]);setAnswer("");notify("Question saved to your bank.","success");}catch(err){notify(`Could not save: ${err.message}`,"error");}};
  const remove=async item=>{try{await deleteDoc(doc(db,"question_bank",item.id));}catch(err){notify(err.message,"error");}};
  const addToQuiz=(item)=>{if(!activeDeck)return notify("Create or select a quiz first.","warning");const nextQuestion={id:`bank-${item.id}-${Date.now()}`,type:"mcq",bloomLevel:"Understand",topic:item.topic,question:item.question,options:item.options,correctAnswer:item.correctAnswer,explanation:"Added from your question bank."};handleDeckGenerated?.({...activeDeck,questions:[...(activeDeck.questions||[]),nextQuestion]});notify("Question added to the selected quiz.","success");};
  const visible=items.filter(x=>`${x.question} ${x.topic}`.toLowerCase().includes(search.toLowerCase()));
  return <div className="stack featurePage"><PageHeader icon={<BookOpen size={22}/>} tone="pink" crumbs={[[null,"Lecturer"],[null,"Content"]]} title="Question bank" subtitle="Build a reusable collection of questions for future assessments."><span className="badge">{items.length} questions</span></PageHeader>
    <Panel title="Add a question" description="Save questions privately to your lecturer account."><form className="questionForm" onSubmit={save}><label>Question<textarea value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Enter the question..." required/></label><label>Topic<input value={topic} onChange={e=>setTopic(e.target.value)} placeholder="e.g. Networking"/></label><div className="optionEditor">{options.map((o,i)=><label key={i}>Option {String.fromCharCode(65+i)}<input value={o} onChange={e=>setOptions(old=>old.map((v,j)=>j===i?e.target.value:v))} required/></label>)}</div><label>Correct answer<select value={answer} onChange={e=>setAnswer(e.target.value)} required><option value="">Choose correct option</option>{options.filter(Boolean).map((o,i)=><option key={i} value={o}>{String.fromCharCode(65+i)} · {o}</option>)}</select></label><button className="primaryBtn" type="submit"><Save size={16}/> Save question</button></form></Panel>
    <Panel title="Saved questions" action={<div className="fieldWithIcon compact"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search bank"/></div>}>{visible.length?<div className="questionBankList">{visible.map((item)=><article className="questionBankItem" key={item.id}><div><span className="badge">{item.topic}</span><h3>{item.question}</h3><small>{item.options?.length||0} options · Correct: {item.correctAnswer}</small><div className="row" style={{marginTop:".55rem"}}><button className="secondaryBtn btnSm" onClick={()=>addToQuiz(item)}><Plus size={14}/> Add to selected quiz</button></div></div><button className="iconAction dangerText" onClick={()=>remove(item)} aria-label="Delete question"><Trash2 size={16}/></button></article>)}</div>:<Empty>No saved questions match your search.</Empty>}</Panel>
  </div>;
}

export function LecturerLeaderboard() {
  const { user, decks=[], submissions=[] }=useOutletContext(); const {notify}=useToast(); const [selected,setSelected]=useState(""); const [published,setPublished]=useState([]);
  const ownDecks=decks.filter(d=>d.ownerUid===user.uid && d.published);
  useEffect(()=>{if(!user?.uid)return;return onSnapshot(query(collection(db,"leaderboards"),where("ownerUid","==",user.uid)),snap=>setPublished(snap.docs.map(d=>({id:d.id,...d.data()}))),()=>{});},[user?.uid]);
  const publish=async()=>{const deck=ownDecks.find(d=>d.id===selected);if(!deck)return notify("Choose a published quiz first.","warning");const rows=submissions.filter(s=>s.deckId===deck.id).sort((a,b)=>(b.percentage||0)-(a.percentage||0)).slice(0,50).map((s,i)=>({rank:i+1,name:s.studentName||"Student",score:s.percentage||0,completedAt:s.submittedAt||""}));try{await setDoc(doc(db,"leaderboards",deck.id),{deckId:deck.id,deckTitle:deck.title,ownerUid:user.uid,updatedAt:new Date().toISOString(),entries:rows});notify("Leaderboard published.","success");}catch(err){notify(err.message,"error");}};
  return <div className="stack featurePage"><PageHeader icon={<Crown size={22}/>} tone="sunny" crumbs={[[null,"Lecturer"],[null,"Class"]]} title="Leaderboard" subtitle="Publish a ranked snapshot of quiz results for students to view."/><Panel title="Publish class leaderboard" description="Only publish names and scores you are comfortable sharing with your class."><div className="inlineForm"><select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select a published quiz</option>{ownDecks.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select><button className="primaryBtn" onClick={publish}><Crown size={16}/> Publish results</button></div></Panel><Panel title="Published leaderboards">{published.length?<div className="questionBankList">{published.map(p=><div className="questionBankItem" key={p.id}><div><h3>{p.deckTitle}</h3><small>{p.entries?.length||0} students · Updated {dateLabel(p.updatedAt)}</small></div><span className="badge success">Published</span></div>)}</div>:<Empty>No leaderboards published yet.</Empty>}</Panel></div>;
}

export function StudentLeaderboard() {
  const { myResults = [] } = useOutletContext();
  const [allBoards,setBoards]=useState([]);
  useEffect(()=>onSnapshot(collection(db,"leaderboards"),snap=>setBoards(snap.docs.map(d=>({id:d.id,...d.data()}))),()=>setBoards([])),[]);
  // Only show rankings for quizzes this student has actually taken.
  const attempted=useMemo(()=>new Set(myResults.map(r=>r.deckId)),[myResults]);
  const boards=allBoards.filter(b=>attempted.has(b.deckId));
  return <div className="stack featurePage"><PageHeader icon={<Crown size={22}/>} tone="sunny" crumbs={[[null,"Student"],[null,"Class"]]} title="Class leaderboard" subtitle="See the latest published class rankings."/>{boards.length?boards.map(board=><Panel key={board.id} title={board.deckTitle} description={`Updated ${dateLabel(board.updatedAt)}`}><div className="leaderRows">{(board.entries||[]).map((e,i)=><div className="leaderRow" key={`${board.id}-${i}`}><span className={`leaderRank rank${Math.min(3,e.rank)}`}>{e.rank}</span><strong>{e.name}</strong><span>{e.score}%</span></div>)}</div></Panel>):<Empty>Leaderboards appear here once your lecturer publishes one for a quiz you have taken.</Empty>}</div>;
}

export function AdminPortal({ user }) {
  const {notify}=useToast(); const navigate=useNavigate(); const location=useLocation();
  const [requests,setRequests]=useState([]); const [users,setUsers]=useState([]);
  const currentTab=location.pathname.split("/")[2] || "overview";
  const tab=["overview","students","lecturers","requests","settings"].includes(currentTab)?currentTab:"overview";
  const [autoApprove,setAutoApprove]=useState(false); const [search,setSearch]=useState("");
  useEffect(()=>{const unsub=onSnapshot(collection(db,"lecturer_requests"),snap=>setRequests(snap.docs.map(d=>({id:d.id,...d.data()})).filter(x=>x.status!=="approved")),err=>notify(`Admin access: ${err.message}`,"error"));return unsub;},[notify]);
  useEffect(()=>onSnapshot(collection(db,"users"),snap=>setUsers(snap.docs.map(d=>({id:d.id,...d.data()}))),err=>notify(`Could not load accounts: ${err.message}`,"warning")),[notify]);
  useEffect(()=>onSnapshot(doc(db,"settings","platform"),snap=>setAutoApprove(Boolean(snap.data()?.autoApproveLecturers)),()=>{}),[]);
  const saveAutoApprove=async value=>{try{await setDoc(doc(db,"settings","platform"),{autoApproveLecturers:value,updatedAt:new Date().toISOString(),updatedBy:user.uid},{merge:true});setAutoApprove(value);notify(`Automatic lecturer approval ${value?"enabled":"disabled"}.`,"success");}catch(err){notify(`Could not update setting: ${err.message}`,"error");}};
  const approve=async req=>{try{await setDoc(doc(db,"users",req.uid),{uid:req.uid,name:req.name,email:req.email,role:"lecturer",emailVerified:true,status:"active",approvedAt:new Date().toISOString()});await updateDoc(doc(db,"lecturer_requests",req.id),{status:"approved",reviewedBy:user.uid,reviewedAt:new Date().toISOString()});notify(`${req.name} approved as lecturer. They can sign in now.`,"success");}catch(err){notify(`Approval failed: ${err.message}`,"error");}};
  const reject=async req=>{try{await updateDoc(doc(db,"lecturer_requests",req.id),{status:"rejected",reviewedBy:user.uid,reviewedAt:new Date().toISOString()});notify("Request rejected.","info");}catch(err){notify(err.message,"error");}};
  const toggleAccount=async account=>{const next=account.status==="disabled"?"active":"disabled";try{await updateDoc(doc(db,"users",account.id),{status:next,statusUpdatedAt:new Date().toISOString(),statusUpdatedBy:user.uid});notify(`${account.name||account.email} ${next=== "active"?"enabled":"disabled"}.`,"success");}catch(err){notify(`Could not update account: ${err.message}`,"error");}};
  const removeAccount=async account=>{if(account.id===user.uid)return notify("You cannot remove your own administrator account.","warning");if(!window.confirm(`Remove the Quizmania profile for ${account.name||account.email}? This does not delete the Firebase Authentication identity.`))return;try{await deleteDoc(doc(db,"users",account.id));notify("Profile removed. For permanent Auth deletion, configure the secure Firebase Admin SDK endpoint described in FIREBASE_SETUP.md.","warning");}catch(err){notify(`Could not remove profile: ${err.message}`,"error");}};
  const visibleUsers=users.filter(u=>(tab==="students"?u.role==="student":tab==="lecturers"?u.role==="lecturer":true)&&`${u.name||""} ${u.email||""} ${u.role||""}`.toLowerCase().includes(search.toLowerCase()));
  const pending=requests.filter(r=>r.status==="pending");
  const tabs=[["overview","Overview"],["students","Student management"],["lecturers","Lecturer management"],["requests","Approval requests"],["settings","Admin settings"]];
  return <main id="main" className="container appMain featurePage stack"><PageHeader icon={<ShieldCheck size={22}/>} tone="" crumbs={[[null,"Quizmania"],[null,"Administration"]]} title="Admin control centre" subtitle="Manage lecturer access and monitor platform accounts."><span className="badge success">Administrator</span></PageHeader>
    <div className="row" style={{gap:".45rem",flexWrap:"wrap"}}>{tabs.map(([id,label])=><button key={id} className={tab===id?"primaryBtn btnSm":"secondaryBtn btnSm"} onClick={()=>{navigate(id==="overview"?"/admin":"/admin/"+id);setSearch("");}}>{label}</button>)}</div>
    {tab==="overview"&&<><div className="featureStats"><div className="statCard"><span>Total accounts</span><strong>{users.length}</strong></div><div className="statCard"><span>Lecturers</span><strong>{users.filter(u=>u.role==="lecturer").length}</strong></div><div className="statCard"><span>Students</span><strong>{users.filter(u=>u.role==="student").length}</strong></div><div className="statCard"><span>Pending requests</span><strong>{pending.length}</strong></div></div><Panel title="Recent accounts" description="Latest registered accounts.">{users.slice().sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||""))).slice(0,8).map(u=><div className="adminRequest" key={u.id}><div><strong>{u.name||"Quizmania user"}</strong><small>{u.email} · {u.role}</small></div><span className={`badge ${u.status==="disabled"?"danger":"success"}`}>{u.status||"active"}</span></div>)}</Panel></>}
    {(tab==="students"||tab==="lecturers")&&<Panel title={tab==="students"?"Student management":"Lecturer management"} description="Search accounts, temporarily disable or re-enable access, or remove a profile."><div className="fieldWithIcon" style={{marginBottom:"1rem"}}><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name, email or role"/></div><div className="responsiveTable"><table className="dataTable"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>{visibleUsers.map(u=><tr key={u.id}><td>{u.name||"—"}</td><td>{u.email||"—"}</td><td><span className="badge">{u.role}</span></td><td><span className={`badge ${u.status==="disabled"?"danger":"success"}`}>{u.status||"active"}</span></td><td><div className="row" style={{gap:".35rem",flexWrap:"nowrap"}}><button className="secondaryBtn btnSm" onClick={()=>toggleAccount(u)}>{u.status==="disabled"?"Enable":"Disable"}</button><button className="secondaryBtn btnSm" onClick={()=>removeAccount(u)} disabled={u.id===user.uid}><Trash2 size={14}/> Remove</button></div></td></tr>)}</tbody></table></div>{!visibleUsers.length&&<Empty>No matching accounts.</Empty>}</Panel>}
    {tab==="requests"&&<Panel title="Lecturer access requests" description="Approve only people who should manage quizzes and student results.">{requests.length?requests.map(req=><div className="adminRequest" key={req.id}><div><strong>{req.name||"New lecturer"}</strong><small>{req.email} · Requested {dateLabel(req.createdAt)}</small><span className={`badge ${req.status==="rejected"?"danger":"warning"}`}>{req.status||"pending"}</span></div>{req.status==="pending"&&<div className="row"><button className="primaryBtn btnSm" onClick={()=>approve(req)}><CheckCircle2 size={15}/> Approve</button><button className="secondaryBtn btnSm" onClick={()=>reject(req)}><X size={15}/> Reject</button></div>}</div>):<Empty>No lecturer requests waiting for review.</Empty>}</Panel>}
    {tab==="settings"&&<Panel title="Lecturer account approval" description="Choose whether newly registered lecturer accounts require manual review."><label className="switchRow"><span><strong>Automatically approve new lecturers</strong><small className="muted" style={{display:"block"}}>When enabled, new lecturer accounts are activated immediately. When disabled, requests stay pending until an admin approves them.</small></span><span className="switch"><input type="checkbox" checked={autoApprove} onChange={e=>saveAutoApprove(e.target.checked)}/><span/></span></label></Panel>}
    <Panel title="Account deletion note" description="Disabling an account blocks Quizmania access. Removing a profile deletes its Firestore user document, but permanent Firebase Authentication deletion requires a trusted server using Firebase Admin SDK credentials; never expose those credentials in the browser." />
  </main>;
}
