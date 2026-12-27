import { useEffect, useState } from 'react';

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const statuses = ['TODO', 'IN_PROGRESS', 'DONE'];
const statusLabel = { TODO: 'To study', IN_PROGRESS: 'Studying', DONE: 'Completed' };

function getSavedUser() {
  try { return JSON.parse(localStorage.getItem('studysathi_user') || 'null'); }
  catch { return null; }
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('studysathi_token'));
  const [user, setUser] = useState(getSavedUser);
  const [subjects, setSubjects] = useState([]);
  const [activeSubject, setActiveSubject] = useState(null);
  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(false);

  const notify = (message, type = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3500);
  };

  const request = async (path, options = {}) => {
    const headers = { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(options.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${API}${path}`, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || 'Request failed');
    return data;
  };

  const loadSubjects = async (selectedId) => {
    try {
      setLoading(true);
      const list = await request('/projects');
      setSubjects(list);
      const selected = list.find((subject) => subject.id === selectedId) || list[0] || null;
      setActiveSubject(selected ? await request(`/projects/${selected.id}`) : null);
    } catch (error) { notify(error.message, 'error'); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (token) loadSubjects(); }, [token]);

  const signIn = async (mode, values) => {
    const data = await request(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(values) });
    localStorage.setItem('studysathi_token', data.token);
    localStorage.setItem('studysathi_user', JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
  };

  const logout = () => {
    localStorage.removeItem('studysathi_token');
    localStorage.removeItem('studysathi_user');
    setToken(null); setUser(null); setSubjects([]); setActiveSubject(null);
  };

  if (!token) return <><AuthScreen onSubmit={signIn} onError={(message) => notify(message, 'error')} /><Toast toast={toast} /></>;

  return <>
    <div className="shell">
      <Sidebar subjects={subjects} activeSubject={activeSubject} user={user} onSelect={loadSubjects} onAdd={() => setShowSubjectModal(true)} onLogout={logout} />
      <main className="workspace">
        {activeSubject ? <SubjectWorkspace subject={activeSubject} request={request} notify={notify} onRefresh={() => loadSubjects(activeSubject.id)} onDeleted={() => loadSubjects()} /> : <EmptyState onAdd={() => setShowSubjectModal(true)} />}
      </main>
    </div>
    {showSubjectModal && <SubjectModal onClose={() => setShowSubjectModal(false)} onCreated={(subject) => { setShowSubjectModal(false); loadSubjects(subject.id); }} request={request} notify={notify} />}
    {loading && <div className="loading">Loading your study space…</div>}
    <Toast toast={toast} />
  </>;
}

function AuthScreen({ onSubmit, onError }) {
  const [mode, setMode] = useState('login');
  const submit = async (event) => {
    event.preventDefault();
    try { await onSubmit(mode, Object.fromEntries(new FormData(event.currentTarget))); }
    catch (error) { onError(error.message); }
  };
  return <main className="auth"><section><p className="eyebrow">AI-POWERED LEARNING</p><h1>Learn smarter.<br /><em>Study deeper.</em></h1><p>Turn notes, textbooks and question papers into clear answers, revision plans and focused study sessions.</p></section><form onSubmit={submit} className="card"><h2>Welcome to StudySathi AI</h2><div className="tabs"><button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Sign in</button><button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Create account</button></div>{mode === 'register' && <label>Name<input required name="name" /></label>}<label>Email<input required type="email" name="email" placeholder="you@example.com" /></label><label>Password<input required minLength="6" type="password" name="password" placeholder="Minimum 6 characters" /></label><button className="primary">{mode === 'login' ? 'Sign in' : 'Create account'}</button><p className="form-note">Keep your notes, study plans and progress in one place.</p></form></main>;
}

function Sidebar({ subjects, activeSubject, user, onSelect, onAdd, onLogout }) {
  return <aside><div className="brand">StudySathi <b>AI</b></div><button className="new-project" onClick={onAdd}>＋ Add subject</button><p className="nav-label">MY SUBJECTS</p><nav>{subjects.length ? subjects.map((subject) => <button key={subject.id} className={`project-link ${activeSubject?.id === subject.id ? 'selected' : ''}`} onClick={() => onSelect(subject.id)}><span>◈</span>{subject.name}<small>{subject._count?.tasks ?? subject.tasks?.length ?? 0}</small></button>) : <p className="empty-side">No subjects yet.</p>}</nav><div className="profile"><span>{user?.name?.slice(0, 1).toUpperCase() || 'S'}</span><div>{user?.name}<small>{user?.email}</small></div><button onClick={onLogout} title="Log out">↪</button></div></aside>;
}

function EmptyState({ onAdd }) { return <section className="empty"><h1>Add your first subject</h1><p>Keep notes, revision plans and study progress together.</p><button className="primary" onClick={onAdd}>Add subject</button></section>; }

function SubjectWorkspace({ subject, request, notify, onRefresh, onDeleted }) {
  const [tab, setTab] = useState('ask');
  const [editingSubject, setEditingSubject] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const items = subject.tasks || [];
  const completed = items.filter((item) => item.status === 'DONE').length;
  const progress = items.length ? Math.round((completed / items.length) * 100) : 0;
  const count = (status) => items.filter((item) => item.status === status).length;

  async function updateStatus(itemId, status) {
    try {
      await request(`/projects/tasks/${itemId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      onRefresh();
    } catch (error) { notify(error.message, 'error'); }
  }

  async function deleteSubject() {
    if (!window.confirm(`Delete ${subject.name} and all its study items?`)) return;
    try {
      await request(`/projects/${subject.id}`, { method: 'DELETE' });
      notify('Subject deleted');
      onDeleted();
    } catch (error) { notify(error.message, 'error'); }
  }

  async function deleteItem(item) {
    if (!window.confirm(`Delete study item: ${item.title}?`)) return;
    try {
      await request(`/projects/tasks/${item.id}`, { method: 'DELETE' });
      notify('Study item deleted');
      onRefresh();
    } catch (error) { notify(error.message, 'error'); }
  }

  return <>
    <header><div><p className="eyebrow">STUDY WORKSPACE</p><h1>{subject.name}</h1><p>{subject.description || 'Add a short study goal for this subject'}</p>{subject.examDate && <p className="muted">Exam date: {new Date(subject.examDate).toLocaleDateString()}</p>}</div><div className="header-actions"><button className="outline" onClick={() => setEditingSubject(true)}>Edit subject</button><button className="outline danger" onClick={deleteSubject}>Delete</button><button className="outline" onClick={() => setSelectedItem({})}>+ Add study item</button></div></header>
    <section className="stats"><Stat value={items.length} label="Study items" /><Stat value={count('TODO')} label="To study" /><Stat value={count('IN_PROGRESS')} label="Studying" /><Stat value={completed} label="Completed" /></section>
    <section className="panel progress-panel"><div><strong>{progress}% complete</strong><span>{completed} of {items.length} study items completed</span></div><div className="progress-track"><div className="progress-fill" style={{ width: `${progress}%` }} /></div></section>
    <section className="grid"><div className="panel tasks"><div className="panel-title"><h2>Study plan</h2><span>{items.length} items</span></div><div className="task-list">{items.length ? items.map((item) => <StudyCard key={item.id} item={item} onStatus={updateStatus} onEdit={() => setSelectedItem(item)} onDelete={() => deleteItem(item)} />) : <p className="muted">No study items yet. Add one or create a plan with AI.</p>}</div></div><AiPanel tab={tab} setTab={setTab} subject={subject} request={request} notify={notify} onRefresh={onRefresh} /></section>
    {editingSubject && <SubjectModal subject={subject} onClose={() => setEditingSubject(false)} onCreated={() => { setEditingSubject(false); onRefresh(); }} request={request} notify={notify} />}
    {selectedItem && <StudyItemModal subject={subject} item={selectedItem.id ? selectedItem : null} request={request} notify={notify} onClose={() => setSelectedItem(null)} onCreated={() => { setSelectedItem(null); onRefresh(); }} />}
  </>;
}

function Stat({ value, label }) { return <div><strong>{value}</strong><span>{label}</span></div>; }
function StudyCard({ item, onStatus, onEdit, onDelete }) { return <article className="task"><div><span className={`priority ${item.priority.toLowerCase()}`}>{item.priority}</span><h4>{item.title}</h4><p>{item.description || 'No notes added'}</p>{item.dueDate && <small>Due: {new Date(item.dueDate).toLocaleDateString()}</small>}{item.acceptanceCriteria?.length ? <small>✓ {item.acceptanceCriteria[0]}</small> : null}</div><div className="task-actions"><select className="status" value={item.status} onChange={(event) => onStatus(item.id, event.target.value)}>{statuses.map((status) => <option key={status} value={status}>{statusLabel[status]}</option>)}</select><button className="text-button" onClick={onEdit}>Edit</button><button className="text-button danger-text" onClick={onDelete}>Delete</button></div></article>; }

function AiPanel({ tab, setTab, subject, request, notify, onRefresh }) {
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const ask = async (event) => { event.preventDefault(); setBusy(true); setAnswer(''); try { const question = new FormData(event.currentTarget).get('question'); const data = await request(`/ai/${subject.id}/ask`, { method: 'POST', body: JSON.stringify({ question }) }); setAnswer(data.answer); } catch (error) { notify(error.message, 'error'); } finally { setBusy(false); } };
  const generate = async (event) => { event.preventDefault(); setBusy(true); try { const featurePrompt = new FormData(event.currentTarget).get('featurePrompt'); const data = await request(`/ai/${subject.id}/generate-tasks`, { method: 'POST', body: JSON.stringify({ featurePrompt }) }); notify(data.message); onRefresh(); } catch (error) { notify(error.message, 'error'); } finally { setBusy(false); } };
  const upload = async (event) => { event.preventDefault(); setBusy(true); try { const data = await request(`/ai/${subject.id}/upload-doc`, { method: 'POST', body: new FormData(event.currentTarget) }); notify(`${data.data.chunksIndexed} study sections indexed`); event.currentTarget.reset(); } catch (error) { notify(error.message, 'error'); } finally { setBusy(false); } };
  const runTool = async (event) => { event.preventDefault(); setBusy(true); setAnswer(''); try { const topic = new FormData(event.currentTarget).get('topic'); const data = await request(`/ai/${subject.id}/study-tools`, { method: 'POST', body: JSON.stringify({ action: tab, topic }) }); setAnswer(typeof data.data === 'string' ? data.data : JSON.stringify(data.data, null, 2)); } catch (error) { notify(error.message, 'error'); } finally { setBusy(false); } };
  const toolTabs = ['summary', 'quiz', 'flashcards'];
  return <div className="right-col"><section className="panel ai"><div className="panel-title"><h2>✦ StudySathi AI</h2><span>Based on your notes</span></div><div className="ai-tabs"><button className={tab === 'ask' ? 'active' : ''} onClick={() => setTab('ask')}>Ask</button><button className={tab === 'generate' ? 'active' : ''} onClick={() => setTab('generate')}>Plan</button><button className={tab === 'upload' ? 'active' : ''} onClick={() => setTab('upload')}>Upload</button><button className={tab === 'summary' ? 'active' : ''} onClick={() => setTab('summary')}>Summary</button><button className={tab === 'quiz' ? 'active' : ''} onClick={() => setTab('quiz')}>Quiz</button><button className={tab === 'flashcards' ? 'active' : ''} onClick={() => setTab('flashcards')}>Cards</button></div>{tab === 'ask' && <form onSubmit={ask}><p className="muted">Ask anything from uploaded notes.</p><textarea required name="question" placeholder="Explain photosynthesis in simple Hindi" /><button className="primary" disabled={busy}>Ask StudySathi AI</button>{answer && <div className="answer"><p>{answer}</p></div>}</form>}{tab === 'generate' && <form onSubmit={generate}><p className="muted">Create a revision plan from your study goal.</p><textarea required name="featurePrompt" placeholder="Create a 7-day revision plan for my DBMS exam" /><button className="primary" disabled={busy}>Create study plan</button></form>}{tab === 'upload' && <form onSubmit={upload}><p className="muted">Upload notes, textbook chapters or question papers (PDF, max 10 MB).</p><input required name="file" type="file" accept="application/pdf" /><button className="primary" disabled={busy}>Upload & index material</button></form>}{toolTabs.includes(tab) && <form onSubmit={runTool}><p className="muted">{tab === 'summary' ? 'Create simple revision notes.' : tab === 'quiz' ? 'Create five MCQs from your notes.' : 'Create quick revision flashcards.'}</p><input name="topic" placeholder="Optional topic, e.g. Chapter 3" /><button className="primary" disabled={busy}>Generate {tab}</button>{answer && <pre className="answer">{answer}</pre>}</form>}</section></div>;
}

function Modal({ title, children, onClose, onSubmit }) { return <div className="overlay"><form className="modal card" onSubmit={onSubmit}><button type="button" className="close" onClick={onClose}>×</button><h2>{title}</h2>{children}<div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button className="primary">Save</button></div></form></div>; }
function SubjectModal({ subject, onClose, onCreated, request, notify }) {
  const isEditing = Boolean(subject);
  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const path = isEditing ? `/projects/${subject.id}` : '/projects';
      const method = isEditing ? 'PATCH' : 'POST';
      const savedSubject = await request(path, { method, body: JSON.stringify(values) });
      notify(isEditing ? 'Subject updated' : 'Subject added');
      onCreated(savedSubject);
    } catch (error) { notify(error.message, 'error'); }
  }
  return <Modal title={isEditing ? 'Edit subject' : 'Add subject'} onClose={onClose} onSubmit={submit}><label>Subject name<input required name="name" defaultValue={subject?.name || ''} placeholder="Biology - Class 12" /></label><label>Study goal<textarea name="description" defaultValue={subject?.description || ''} placeholder="Finish genetics revision before the exam" /></label><label>Exam date<input name="examDate" type="date" defaultValue={subject?.examDate?.slice(0, 10) || ''} /></label></Modal>;
}
function StudyItemModal({ subject, item, onClose, onCreated, request, notify }) {
  const isEditing = Boolean(item);
  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const path = isEditing ? `/projects/tasks/${item.id}` : `/projects/${subject.id}/tasks`;
      const method = isEditing ? 'PATCH' : 'POST';
      await request(path, { method, body: JSON.stringify(values) });
      notify(isEditing ? 'Study item updated' : 'Study item added');
      onCreated();
    } catch (error) { notify(error.message, 'error'); }
  }
  return <Modal title={isEditing ? 'Edit study item' : 'Add study item'} onClose={onClose} onSubmit={submit}><label>Topic or activity<input required name="title" defaultValue={item?.title || ''} placeholder="Revise cell structure notes" /></label><label>Notes<textarea name="description" defaultValue={item?.description || ''} placeholder="Read chapter 2 and solve practice questions" /></label><div className="two"><label>Priority<select name="priority" defaultValue={item?.priority || 'MEDIUM'}><option>MEDIUM</option><option>HIGH</option><option>LOW</option></select></label><label>Study sessions<input name="storyPoints" type="number" min="1" defaultValue={item?.storyPoints || 1} /></label></div><label>Due date<input name="dueDate" type="date" defaultValue={item?.dueDate?.slice(0, 10) || ''} /></label></Modal>;
}
function Toast({ toast }) { return toast ? <div className={`toast ${toast.type}`}>{toast.message}</div> : null; }
