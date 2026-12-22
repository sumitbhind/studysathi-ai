import './style.css';

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
let token = localStorage.getItem('studysathi_token');
let user = JSON.parse(localStorage.getItem('studysathi_user') || 'null');
let subjects = [], activeSubject = null;
const app = document.querySelector('#app');
const escape = (value = '') => String(value).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));

async function request(path, options = {}) {
  const headers = { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${API}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Request failed');
  return data;
}
function flash(message, type = 'success') { document.querySelector('#toast').innerHTML = `<div class="toast ${type}">${escape(message)}</div>`; setTimeout(() => document.querySelector('#toast').innerHTML = '', 3500); }

function authScreen() {
  app.innerHTML = `<main class="auth"><section><p class="eyebrow">AI-POWERED LEARNING</p><h1>Learn smarter.<br><em>Study deeper.</em></h1><p>Turn notes, textbooks and question papers into clear answers, revision plans and focused study sessions.</p></section><form id="authForm" class="card"><h2>Welcome to StudySathi AI</h2><div class="tabs"><button type="button" data-mode="login" class="active">Sign in</button><button type="button" data-mode="register">Create account</button></div><div id="nameField" hidden><label>Name<input name="name" /></label></div><label>Email<input required type="email" name="email" placeholder="you@example.com" /></label><label>Password<input required minlength="6" type="password" name="password" placeholder="Minimum 6 characters" /></label><button class="primary" id="authSubmit">Sign in</button><p class="form-note">Keep your notes, study plans and progress in one place.</p></form></main><div id="toast"></div>`;
  let mode = 'login';
  document.querySelectorAll('[data-mode]').forEach(button => button.onclick = () => { mode = button.dataset.mode; document.querySelectorAll('[data-mode]').forEach(item => item.classList.toggle('active', item === button)); document.querySelector('#nameField').hidden = mode === 'login'; document.querySelector('#authSubmit').textContent = mode === 'login' ? 'Sign in' : 'Create account'; });
  document.querySelector('#authForm').onsubmit = async event => { event.preventDefault(); try { const data = await request(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(event.target))) }); token = data.token; user = data.user; localStorage.setItem('studysathi_token', token); localStorage.setItem('studysathi_user', JSON.stringify(user)); await loadSubjects(); } catch (error) { flash(error.message, 'error'); } };
}

async function loadSubjects(selectId) {
  try { subjects = await request('/projects'); activeSubject = subjects.find(subject => subject.id === selectId) || subjects[0] || null; if (activeSubject) activeSubject = await request(`/projects/${activeSubject.id}`); dashboard(); } catch (error) { flash(error.message, 'error'); }
}
const statusLabel = status => ({ TODO: 'To study', IN_PROGRESS: 'Studying', DONE: 'Completed' }[status]);
function studyCard(item) { return `<article class="task"><div><span class="priority ${item.priority.toLowerCase()}">${item.priority}</span><h4>${escape(item.title)}</h4><p>${escape(item.description || 'No notes added')}</p>${item.acceptanceCriteria?.length ? `<small>✓ ${escape(item.acceptanceCriteria[0])}</small>` : ''}</div><select class="status" data-task="${item.id}">${['TODO', 'IN_PROGRESS', 'DONE'].map(status => `<option ${item.status === status ? 'selected' : ''} value="${status}">${statusLabel(status)}</option>`).join('')}</select></article>`; }

function dashboard() {
  const items = activeSubject?.tasks || [];
  app.innerHTML = `<div class="shell"><aside><div class="brand">StudySathi <b>AI</b></div><button class="new-project" id="newSubject">＋ Add subject</button><p class="nav-label">MY SUBJECTS</p><nav>${subjects.map(subject => `<button class="project-link ${activeSubject?.id === subject.id ? 'selected' : ''}" data-subject="${subject.id}"><span>◈</span>${escape(subject.name)}<small>${subject._count?.tasks ?? subject.tasks?.length ?? 0}</small></button>`).join('') || '<p class="empty-side">No subjects yet.</p>'}</nav><div class="profile"><span>${escape(user?.name?.slice(0, 1).toUpperCase() || 'S')}</span><div>${escape(user?.name || '')}<small>${escape(user?.email || '')}</small></div><button id="logout" title="Log out">↪</button></div></aside><main class="workspace">${activeSubject ? subjectView(items) : emptyView()}</main></div><div id="toast"></div>`;
  document.querySelectorAll('[data-subject]').forEach(button => button.onclick = () => loadSubjects(button.dataset.subject));
  document.querySelector('#newSubject').onclick = showSubjectModal;
  document.querySelector('#logout').onclick = () => { localStorage.removeItem('studysathi_token'); localStorage.removeItem('studysathi_user'); token = null; user = null; authScreen(); };
  bindEvents();
}
function emptyView() { return `<section class="empty"><h1>Add your first subject</h1><p>Keep notes, revision plans and study progress together.</p><button class="primary" id="emptyCreate">Add subject</button></section>`; }
function subjectView(items) {
  const count = status => items.filter(item => item.status === status).length;
  return `<header><div><p class="eyebrow">STUDY WORKSPACE</p><h1>${escape(activeSubject.name)}</h1><p>${escape(activeSubject.description || 'Add a short study goal for this subject')}</p></div><button class="outline" id="createTask">＋ Add study item</button></header><section class="stats"><div><strong>${items.length}</strong><span>Study items</span></div><div><strong>${count('TODO')}</strong><span>To study</span></div><div><strong>${count('IN_PROGRESS')}</strong><span>Studying</span></div><div><strong>${count('DONE')}</strong><span>Completed</span></div></section><section class="grid"><div class="panel tasks"><div class="panel-title"><h2>Study plan</h2><span>${items.length} items</span></div><div class="task-list">${items.length ? items.map(studyCard).join('') : '<p class="muted">No study items yet. Add one or create a plan with AI.</p>'}</div></div><div class="right-col"><section class="panel ai"><div class="panel-title"><h2>✦ StudySathi AI</h2><span>Based on your notes</span></div><div class="ai-tabs"><button class="active" data-ai="ask">Ask notes</button><button data-ai="generate">Study plan</button><button data-ai="upload">Upload material</button></div><div id="aiContent"></div></section></div></section>`;
}
function bindEvents() {
  document.querySelector('#emptyCreate')?.addEventListener('click', showSubjectModal); document.querySelector('#createTask')?.addEventListener('click', showStudyModal);
  document.querySelectorAll('.status').forEach(select => select.onchange = async () => { try { await request(`/projects/tasks/${select.dataset.task}/status`, { method: 'PATCH', body: JSON.stringify({ status: select.value }) }); await loadSubjects(activeSubject.id); } catch (error) { flash(error.message, 'error'); } });
  document.querySelectorAll('[data-ai]').forEach(button => button.onclick = () => renderAI(button.dataset.ai)); if (activeSubject) renderAI('ask');
}
function renderAI(mode) {
  document.querySelectorAll('[data-ai]').forEach(button => button.classList.toggle('active', button.dataset.ai === mode)); const box = document.querySelector('#aiContent');
  if (mode === 'ask') box.innerHTML = `<p class="muted">Ask anything from uploaded notes, books or previous-year papers.</p><form id="askForm"><textarea name="question" required placeholder="Explain photosynthesis in simple Hindi"></textarea><button class="primary">Ask StudySathi AI</button></form><div id="answer"></div>`;
  if (mode === 'generate') box.innerHTML = `<p class="muted">Describe what you need to prepare and AI will create a revision plan.</p><form id="genForm"><textarea name="featurePrompt" required placeholder="Create a 7-day revision plan for my DBMS exam"></textarea><button class="primary">Create study plan</button></form>`;
  if (mode === 'upload') box.innerHTML = `<p class="muted">Upload notes, textbook chapters or question papers (PDF, max 10 MB).</p><form id="uploadForm"><input name="file" required type="file" accept="application/pdf" /><button class="primary">Upload & index material</button></form>`;
  document.querySelector('#askForm')?.addEventListener('submit', askAI); document.querySelector('#genForm')?.addEventListener('submit', generatePlan); document.querySelector('#uploadForm')?.addEventListener('submit', uploadMaterial);
}
async function askAI(event) { event.preventDefault(); const answer = document.querySelector('#answer'); answer.innerHTML = '<p class="muted">Reading your study material…</p>'; try { const question = new FormData(event.target).get('question'); const data = await request(`/ai/${activeSubject.id}/ask`, { method: 'POST', body: JSON.stringify({ question }) }); answer.innerHTML = `<div class="answer"><p>${escape(data.answer)}</p>${data.sources?.length ? `<small>Sources: ${data.sources.map(source => `${escape(source.fileName)} p.${source.page}`).join(', ')}</small>` : ''}</div>`; } catch (error) { answer.innerHTML = ''; flash(error.message, 'error'); } }
async function generatePlan(event) { event.preventDefault(); const button = event.target.querySelector('button'); button.disabled = true; button.textContent = 'Creating plan…'; try { const featurePrompt = new FormData(event.target).get('featurePrompt'); const data = await request(`/ai/${activeSubject.id}/generate-tasks`, { method: 'POST', body: JSON.stringify({ featurePrompt }) }); flash(data.message); await loadSubjects(activeSubject.id); } catch (error) { flash(error.message, 'error'); } finally { button.disabled = false; button.textContent = 'Create study plan'; } }
async function uploadMaterial(event) { event.preventDefault(); const button = event.target.querySelector('button'); button.disabled = true; button.textContent = 'Indexing…'; try { const data = await request(`/ai/${activeSubject.id}/upload-doc`, { method: 'POST', body: new FormData(event.target) }); flash(`${data.data.chunksIndexed} study sections indexed`); event.target.reset(); } catch (error) { flash(error.message, 'error'); } finally { button.disabled = false; button.textContent = 'Upload & index material'; } }
function modal(title, fields, onSubmit) { document.body.insertAdjacentHTML('beforeend', `<div class="overlay"><form class="modal card" id="modalForm"><button type="button" class="close">×</button><h2>${title}</h2>${fields}<div class="modal-actions"><button type="button" class="ghost close">Cancel</button><button class="primary">Save</button></div></form></div>`); const overlay = document.querySelector('.overlay'); overlay.querySelectorAll('.close').forEach(button => button.onclick = () => overlay.remove()); overlay.querySelector('#modalForm').onsubmit = async event => { event.preventDefault(); await onSubmit(Object.fromEntries(new FormData(event.target))); overlay.remove(); }; }
function showSubjectModal() { modal('Add subject', `<label>Subject name<input required name="name" placeholder="Biology – Class 12" /></label><label>Study goal<textarea name="description" placeholder="Finish genetics revision before the exam"></textarea></label>`, async data => { try { const subject = await request('/projects', { method: 'POST', body: JSON.stringify(data) }); flash('Subject added'); await loadSubjects(subject.id); } catch (error) { flash(error.message, 'error'); } }); }
function showStudyModal() { modal('Add study item', `<label>Topic or activity<input required name="title" placeholder="Revise cell structure notes" /></label><label>Notes<textarea name="description" placeholder="Read chapter 2 and solve practice questions"></textarea></label><div class="two"><label>Priority<select name="priority"><option>MEDIUM</option><option>HIGH</option><option>LOW</option></select></label><label>Study sessions<input name="storyPoints" type="number" min="1" value="1" /></label></div>`, async data => { try { await request(`/projects/${activeSubject.id}/tasks`, { method: 'POST', body: JSON.stringify(data) }); flash('Study item added'); await loadSubjects(activeSubject.id); } catch (error) { flash(error.message, 'error'); } }); }

token ? loadSubjects() : authScreen();
