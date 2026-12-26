// نسخهٔ آزمایشی در حافظه (فقط برای تست رابط با ?mock=1) — هیچ ارتباطی با Supabase ندارد.
const uid = () => crypto.randomUUID();
const S = { session: null, orgs: [], profiles: [], roles: [], statuses: [], tasks: [], comments: [], needs: [], reqs: [], audit: [], pw: {} };
const ALL = ['view_inventory', 'manage_inventory', 'manage_org', 'manage_team', 'manage_roles', 'manage_statuses', 'assign_tasks', 'approve_tasks', 'view_reports', 'manage_workflows'];
let listeners = [];
const emit = (t) => listeners.forEach((f) => f(t));
const cur = () => S.profiles.find((p) => p.id === S.session);
const perms = () => { const p = cur(); if (p.is_owner) return ALL; return S.roles.find((r) => r.id === p.role_id)?.permissions || []; };
const need = (p) => { if (!perms().includes(p)) throw new Error('اجازهٔ این کار را نداری.'); };
const log = (t, op, d) => S.audit.unshift({ id: S.audit.length + 1, table_name: t, op, new_data: d, actor_id: S.session, at: new Date().toISOString() });
export async function init() {}
export async function slugAvailable(s) { return !S.orgs.some((o) => o.slug === s); }
export async function signUpOrg({ orgName, slug, username, name, password }) {
  if (password.length < 8) throw new Error('رمز عبور خیلی کوتاه است (حداقل ۸ نویسه).');
  const org = { id: uid(), name: orgName, slug, settings: {} }; S.orgs.push(org);
  const mk = (n, p) => { const r = { id: uid(), name: n, permissions: p, is_system: true }; S.roles.push(r); return r; };
  const owner = mk('مالک', ALL); mk('مدیر', ['manage_team', 'assign_tasks', 'approve_tasks', 'view_reports']); mk('عضو', []);
  [['انجام‌نشده', '#8a8f98', 'todo', true], ['در حال انجام', '#2f6fdb', 'active'], ['در انتظار بررسی', '#d98e04', 'review'], ['تأییدشده', '#1f9d55', 'done'], ['ردشده', '#d64545', 'rejected']]
    .forEach((x, i) => S.statuses.push({ id: uid(), name: x[0], color: x[1], category: x[2], position: i, is_default: !!x[3] }));
  const p = { id: uid(), organization_id: org.id, name, username, role_id: owner.id, parent_id: null, is_owner: true, active: true };
  S.profiles.push(p); S.pw[p.id] = password; S.session = p.id;
}
export async function signIn(slug, username, password) {
  const org = S.orgs.find((o) => o.slug === slug); const p = org && S.profiles.find((x) => x.username === username);
  if (!p || S.pw[p.id] !== password) throw new Error('نام کاربری، کد سازمان یا رمز اشتباه است.'); S.session = p.id;
}
export async function signOut() { S.session = null; }
export async function getSession() { return S.session ? { user: { id: S.session } } : null; }
export async function me() { const p = cur(); if (!p) return null; return { profile: p, org: S.orgs[0], perms: perms() }; }
const tdir = () => S.profiles.map((p) => ({ id: p.id, name: p.name, username: p.username, role_name: S.roles.find((r) => r.id === p.role_id)?.name, parent_id: p.parent_id, active: p.active }));
export async function loadTeam() { return tdir(); }
export async function loadStatuses() { return [...S.statuses].sort((a, b) => a.position - b.position); }
export async function loadRoles() { return S.roles; }
export async function loadTasks() {
  const p = cur(); if (p.is_owner || perms().includes('assign_tasks')) return [...S.tasks];
  return S.tasks.filter((t) => t.assignee_id === p.id || t.created_by === p.id);
}
export async function createTask(t) { need('assign_tasks'); const d = S.statuses.find((s) => s.is_default); const r = { id: uid(), note: '', due_date: null, fields: {}, created_by: S.session, status_id: d.id, created_at: new Date().toISOString(), ...t }; S.tasks.unshift(r); log('tasks', 'INSERT', r); emit('tasks'); return r; }
export async function updateTask(id, patch) {
  const t = S.tasks.find((x) => x.id === id); const manager = perms().includes('assign_tasks');
  if (!manager) { const keys = Object.keys(patch).filter((k) => k !== 'status_id'); if (keys.length) throw new Error('اجازهٔ این کار را نداری.'); const c = S.statuses.find((s) => s.id === patch.status_id)?.category; if (!['todo', 'active', 'review'].includes(c)) throw new Error('اجازهٔ این کار را نداری.'); }
  else if (patch.status_id) { const c = S.statuses.find((s) => s.id === patch.status_id)?.category; if (['done', 'rejected'].includes(c) && !perms().includes('approve_tasks')) throw new Error('اجازهٔ این کار را نداری.'); }
  if (patch.status_id) { const c = S.statuses.find((s) => s.id === patch.status_id)?.category; if (['review', 'done'].includes(c) && S.deps.some((d) => d.task_id === id && S.statuses.find((s) => s.id === S.tasks.find((x) => x.id === d.depends_on_id).status_id).category !== 'done')) throw new Error('پیش‌نیازهای این وظیفه هنوز تأیید نشده‌اند.'); }
  const oc = S.statuses.find((s) => s.id === t.status_id)?.category;
  Object.assign(t, patch); log('tasks', 'UPDATE', patch); emit('tasks');
  if (patch.status_id) { const nc = S.statuses.find((s) => s.id === t.status_id)?.category; S.reqs.filter((r) => r.task_id === id).forEach((r) => { if (nc === 'done' && oc !== 'done' && r.status === 'accepted') r.status = 'done'; else if (oc === 'done' && nc !== 'done' && r.status === 'done') r.status = 'accepted'; }); emit('requests'); }
}
export async function deleteTask(id) { need('assign_tasks'); S.tasks = S.tasks.filter((t) => t.id !== id); emit('tasks'); }
export async function loadComments(id) { return S.comments.filter((c) => c.task_id === id); }
export async function addComment(task_id, body) { S.comments.push({ id: uid(), task_id, body, author_id: S.session, created_at: new Date().toISOString() }); emit('task_comments'); }
export const ATT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
export const ATT_MAX = 10 * 1024 * 1024;
S.atts = []; S.docs = []; S.dAcc = []; S.dReq = [];
export async function loadAttachments(id) { return S.atts.filter((a) => a.task_id === id); }
export async function addAttachment(orgId, task_id, f) { S.atts.push({ id: uid(), task_id, file_name: f.name, mime: f.type, size_bytes: f.size, path: 'mock/' + f.name, uploaded_by: S.session, created_at: new Date().toISOString() }); }
export async function attachmentUrl() { return 'about:blank'; }
export async function deleteAttachment(a) { if (a.uploaded_by !== S.session && !perms().includes('assign_tasks')) throw new Error('اجازهٔ این کار را نداری.'); S.atts = S.atts.filter((x) => x.id !== a.id); }
S.wf = []; S.st = []; S.tr = []; S.inst = []; S.hist = [];
export async function loadWorkflows() { return { workflows: S.wf, stages: [...S.st].sort((a, b) => a.position - b.position), transitions: S.tr }; }
export async function saveWorkflow(w) { need('manage_workflows'); if (w.id) Object.assign(S.wf.find((x) => x.id === w.id), { name: w.name, description: w.description }); else S.wf.push({ id: uid(), name: w.name, description: w.description || '', active: false }); emit('workflows'); }
export async function deleteWorkflow(id) { need('manage_workflows'); S.wf = S.wf.filter((x) => x.id !== id); S.st = S.st.filter((x) => x.workflow_id !== id); S.tr = S.tr.filter((x) => x.workflow_id !== id); emit('workflows'); }
export async function workflowProblems(id) {
  const st = S.st.filter((s) => s.workflow_id === id), tr = S.tr.filter((t) => t.workflow_id === id), p = [];
  if (st.filter((s) => s.is_start).length !== 1) p.push('باید دقیقاً یک مرحلهٔ شروع داشته باشد'); if (!st.some((s) => s.is_end)) p.push('باید دست‌کم یک مرحلهٔ پایان داشته باشد');
  for (const s of st) if (!s.is_end && !tr.some((t) => t.from_stage_id === s.id)) p.push(`مرحلهٔ «${s.name}» راه خروج ندارد`);
  const reach = new Set(st.filter((s) => s.is_start).map((s) => s.id)); let ch = true; while (ch) { ch = false; for (const t of tr) if (reach.has(t.from_stage_id) && !reach.has(t.to_stage_id)) { reach.add(t.to_stage_id); ch = true; } }
  for (const s of st) if (!reach.has(s.id)) p.push(`مرحلهٔ «${s.name}» از شروع قابل‌دسترس نیست`); return p;
}
export async function setWorkflowActive(id, active) { need('manage_workflows'); if (active) { const p = await workflowProblems(id); if (p.length) throw new Error('فرایند معتبر نیست: ' + p.join('؛ ')); } S.wf.find((x) => x.id === id).active = active; emit('workflows'); }
const locked = (wid) => { if (S.wf.find((x) => x.id === wid)?.active) throw new Error('ابتدا فرایند را غیرفعال کن.'); };
export async function saveStage(s) { need('manage_workflows'); locked(s.workflow_id || S.st.find((x) => x.id === s.id).workflow_id); const row = { name: s.name, position: s.position ?? 0, owner_id: s.owner_id || null, owner_role_id: s.owner_role_id || null, is_start: !!s.is_start, is_end: !!s.is_end }; if (row.is_start && row.is_end) throw new Error('مرحله نمی‌تواند هم شروع و هم پایان باشد.'); if (s.id) Object.assign(S.st.find((x) => x.id === s.id), row); else S.st.push({ id: uid(), workflow_id: s.workflow_id, ...row }); emit('workflow_stages'); }
export async function deleteStage(id) { need('manage_workflows'); locked(S.st.find((x) => x.id === id).workflow_id); S.st = S.st.filter((x) => x.id !== id); S.tr = S.tr.filter((t) => t.from_stage_id !== id && t.to_stage_id !== id); emit('workflow_stages'); }
export async function saveTransition(t) { need('manage_workflows'); locked(t.workflow_id); if (t.from_stage_id === t.to_stage_id) throw new Error('مبدأ و مقصد یکی است.'); if (S.st.find((x) => x.id === t.from_stage_id).is_end) throw new Error('از مرحلهٔ پایان نمی‌شود خارج شد.'); S.tr.push({ id: uid(), ...t }); emit('workflow_transitions'); }
export async function deleteTransition(id) { need('manage_workflows'); locked(S.tr.find((x) => x.id === id).workflow_id); S.tr = S.tr.filter((x) => x.id !== id); emit('workflow_transitions'); }
const canAct = (i) => { const s = S.st.find((x) => x.id === i.current_stage_id); const me = cur(); return i.status === 'running' && (s.owner_id === me.id || (s.owner_role_id && s.owner_role_id === me.role_id) || (!s.owner_id && !s.owner_role_id && i.started_by === me.id) || perms().includes('manage_workflows')); };
export async function loadInstances() { return S.inst.filter((i) => i.started_by === S.session || canAct(i) || S.hist.some((h) => h.instance_id === i.id && h.actor_id === S.session) || perms().includes('manage_workflows')); }
export async function loadHistory(id) { return S.hist.filter((h) => h.instance_id === id); }
export async function startWorkflow(wf, title) { const w = S.wf.find((x) => x.id === wf); if (!w?.active) throw new Error('فرایند در دسترس نیست.'); const s = S.st.find((x) => x.workflow_id === wf && x.is_start); const i = { id: uid(), workflow_id: wf, title, current_stage_id: s.id, status: 'running', started_by: S.session, started_at: new Date().toISOString() }; S.inst.unshift(i); S.hist.push({ id: S.hist.length + 1, instance_id: i.id, from_stage_id: null, to_stage_id: s.id, actor_id: S.session, note: 'شروع', at: i.started_at }); emit('workflow_instances'); return i.id; }
export async function advance(id, trId, note) { const i = S.inst.find((x) => x.id === id); if (!canAct(i)) throw new Error('اجازهٔ این کار را نداری.'); const t = S.tr.find((x) => x.id === trId && x.from_stage_id === i.current_stage_id); if (!t) throw new Error('این انتقال از مرحلهٔ فعلی ممکن نیست.'); const d = S.st.find((x) => x.id === t.to_stage_id); S.hist.push({ id: S.hist.length + 1, instance_id: id, from_stage_id: i.current_stage_id, to_stage_id: d.id, transition_id: trId, actor_id: S.session, note: note || '', at: new Date().toISOString() }); i.current_stage_id = d.id; if (d.is_end) i.status = 'completed'; emit('workflow_instances'); }
export async function cancelInstance(id, note) { const i = S.inst.find((x) => x.id === id); if (!(i.started_by === S.session || perms().includes('manage_workflows'))) throw new Error('اجازهٔ این کار را نداری.'); i.status = 'cancelled'; S.hist.push({ id: S.hist.length + 1, instance_id: id, from_stage_id: i.current_stage_id, to_stage_id: i.current_stage_id, actor_id: S.session, note: 'لغو: ' + (note || ''), at: new Date().toISOString() }); emit('workflow_instances'); }
S.proj = []; S.deps = []; S.pdr = [];
export async function loadProjects() { return S.proj; }
export async function saveProject(p) { need('assign_tasks'); if (p.id) { const { status, ...rest } = p; Object.assign(S.proj.find((x) => x.id === p.id), rest); } else S.proj.push({ status: 'active', description: '', archived_at: null, kind: null, fields: {}, ...p, created_by: S.session, id: uid() }); emit('projects'); }
const nrm = (t) => String(t || '').trim().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').toLowerCase();
export async function loadNeeds() { return S.needs.map((n) => ({ ...n })); }
export async function needsStatus() {
  return S.needs.filter((n) => S.proj.find((p) => p.id === n.project_id)?.status === 'active').map((n) => {
    const hits = S.inv.filter((i) => nrm(i.name) === nrm(n.name) || (i.code && nrm(i.code) === nrm(n.name))); const have = hits.reduce((a, i) => a + Number(i.qty), 0);
    return { id: n.id, project_id: n.project_id, kind: n.kind, name: n.name, qty: n.qty, unit: n.unit, have, status: have >= n.qty ? 'ok' : hits.length ? 'short' : 'missing' }; });
}
export async function saveNeed(n) {
  need('assign_tasks'); if (!(Number(n.qty) > 0)) throw new Error('تعداد باید بیشتر از صفر باشد.');
  if (n.id) Object.assign(S.needs.find((x) => x.id === n.id), { kind: n.kind, name: n.name, qty: n.qty, unit: n.unit || '' }); else S.needs.push({ id: uid(), project_id: n.project_id, kind: n.kind, name: n.name, qty: n.qty, unit: n.unit || '' });
  emit('project_needs'); }
export async function deleteNeed(id) { need('assign_tasks'); S.needs = S.needs.filter((x) => x.id !== id); emit('project_needs'); }
export async function loadRequests() { const p = cur(), all = p.is_owner || perms().includes('approve_tasks'); return S.reqs.filter((r) => all || r.requester_id === p.id || r.recipient_id === p.id).map((r) => ({ ...r })).reverse(); }
export async function createRequest(r) {
  const p = cur(); if (!r.title?.trim()) throw new Error('عنوان لازم است.'); if (r.recipient_id === p.id) throw new Error('درخواست را نمی‌شود برای خودت فرستاد.');
  if (!S.profiles.some((x) => x.id === r.recipient_id)) throw new Error('گیرنده پیدا نشد.');
  if (r.blocks_task_id && S.tasks.find((t) => t.id === r.blocks_task_id)?.assignee_id !== p.id) throw new Error('فقط وظیفهٔ خودت را می‌شود مسدود کرد.');
  S.reqs.push({ id: uid(), kind: r.kind || 'سایر', title: r.title.trim(), note: r.note || '', requester_id: p.id, recipient_id: r.recipient_id, project_id: r.project_id || null, blocks_task_id: r.blocks_task_id || null, status: 'pending', reject_note: '', task_id: null, created_at: new Date().toISOString() }); emit('requests'); }
export async function decideRequest(id, accept, reason) {
  const p = cur(), r = S.reqs.find((x) => x.id === id); if (!r || r.recipient_id !== p.id || r.status !== 'pending') throw new Error('اجازهٔ این کار را نداری.');
  if (accept) { const d = S.statuses.find((s) => s.is_default); const t = { id: uid(), title: `${r.kind}: ${r.title} (برای ${S.profiles.find((x) => x.id === r.requester_id)?.name || '؟'})`.slice(0, 200), note: r.note, due_date: null, fields: {}, assignee_id: p.id, created_by: p.id, project_id: r.project_id, status_id: d.id, created_at: new Date().toISOString() };
    S.tasks.unshift(t); if (r.blocks_task_id) S.deps.push({ task_id: r.blocks_task_id, depends_on_id: t.id }); Object.assign(r, { status: 'accepted', task_id: t.id }); emit('tasks'); emit('task_deps'); }
  else Object.assign(r, { status: 'rejected', reject_note: (reason || '').slice(0, 300) });
  emit('requests'); }
export async function deleteRequest(id) { const p = cur(); const r = S.reqs.find((x) => x.id === id); if (!r || (r.requester_id !== p.id && !p.is_owner)) throw new Error('اجازهٔ این کار را نداری.'); S.reqs = S.reqs.filter((x) => x.id !== id); emit('requests'); }
const direct = (pr) => cur().is_owner || pr.created_by === S.session;
export async function loadDeleteRequests() { const p = cur(); return S.pdr.filter((r) => p.is_owner || perms().includes('assign_tasks') || r.requested_by === p.id || r.lead_id === p.id).map((r) => ({ ...r })).reverse(); }
export async function requestProjectDelete(id) {
  const pr = S.proj.find((x) => x.id === id); if (!pr || pr.archived_at || !(cur().is_owner || perms().includes('assign_tasks') || pr.lead_id === S.session)) throw new Error('اجازهٔ این کار را نداری.');
  const row = { id: uid(), project_id: id, project_name: pr.name, requested_by: S.session, lead_id: pr.lead_id || null, created_at: new Date().toISOString(), decided_by: null, decided_at: null };
  if (direct(pr)) { Object.assign(pr, { status: 'archived', archived_at: row.created_at, archived_by: S.session }); S.pdr.push({ ...row, status: 'approved', decided_by: S.session, decided_at: row.created_at }); emit('projects'); return 'archived'; }
  if (S.pdr.some((r) => r.project_id === id && r.status === 'pending')) throw new Error('برای این پروژه درخواست حذف در انتظار هست.');
  S.pdr.push({ ...row, status: 'pending' }); emit('projects'); return 'pending';
}
export async function decideProjectDelete(rid, approve) {
  const r = S.pdr.find((x) => x.id === rid), pr = r && S.proj.find((x) => x.id === r.project_id);
  if (!r || r.status !== 'pending' || r.requested_by === S.session || !pr || !direct(pr)) throw new Error('اجازهٔ این کار را نداری.');
  r.status = approve ? 'approved' : 'rejected'; r.decided_by = S.session; r.decided_at = new Date().toISOString();
  if (approve) Object.assign(pr, { status: 'archived', archived_at: r.decided_at, archived_by: S.session }); emit('projects');
}
export async function restoreProject(id, lead) {
  const pr = S.proj.find((x) => x.id === id); if (!pr || !pr.archived_at || !(direct(pr) || pr.lead_id === S.session)) throw new Error('اجازهٔ این کار را نداری.');
  Object.assign(pr, { status: 'active', archived_at: null, archived_by: null, lead_id: lead || pr.lead_id }); emit('projects');
}
export async function loadDeps() { return S.deps; }
export async function addDep(task_id, depends_on_id) { need('assign_tasks'); if (task_id === depends_on_id) throw new Error('وابستگی به خود ممکن نیست.'); const reach = (id, seen = new Set()) => { for (const d of S.deps.filter((x) => x.task_id === id)) if (!seen.has(d.depends_on_id)) { seen.add(d.depends_on_id); reach(d.depends_on_id, seen); } return seen; }; if (reach(depends_on_id).has(task_id)) throw new Error('این وابستگی حلقه می‌سازد.'); S.deps.push({ task_id, depends_on_id }); emit('task_deps'); }
export async function removeDep(task_id, depends_on_id) { need('assign_tasks'); S.deps = S.deps.filter((d) => !(d.task_id === task_id && d.depends_on_id === depends_on_id)); emit('task_deps'); }
export async function saveStatus(s) { need('manage_statuses'); if (s.id) Object.assign(S.statuses.find((x) => x.id === s.id), s); else S.statuses.push({ id: uid(), is_default: false, ...s }); emit('task_statuses'); }
export async function deleteStatus(id) { need('manage_statuses'); if (S.tasks.some((t) => t.status_id === id)) throw new Error('وظیفه‌ای با این وضعیت وجود دارد.'); S.statuses = S.statuses.filter((s) => s.id !== id); emit('task_statuses'); }
export async function saveRole(r) { need('manage_roles'); if (r.permissions.some((x) => !perms().includes(x))) throw new Error('اجازهٔ این کار را نداری.'); if (r.id) Object.assign(S.roles.find((x) => x.id === r.id), r); else S.roles.push({ id: uid(), ...r }); emit('roles'); }
export async function deleteRole(id) { need('manage_roles'); S.roles = S.roles.filter((r) => r.id !== id); emit('roles'); }
export async function addMember(slug, { username, name, password, parent, role }) {
  need('manage_team'); if (password.length < 8) throw new Error('رمز عبور خیلی کوتاه است (حداقل ۸ نویسه).'); if (S.profiles.some((p) => p.username === username)) throw new Error('این نام کاربری قبلاً ثبت شده است.');
  const p = { id: uid(), organization_id: S.orgs[0].id, name, username, role_id: role || null, parent_id: parent || cur().id, is_owner: false, active: true }; S.profiles.push(p); S.pw[p.id] = password; emit('profiles');
}
export async function setMember(id, { name, parent, role, active }) { need('manage_team'); Object.assign(S.profiles.find((p) => p.id === id), { name, parent_id: parent || null, role_id: role || null, active }); emit('profiles'); }
export async function resetPassword(id, pw) { need('manage_team'); if (pw.length < 8) throw new Error('رمز عبور خیلی کوتاه است (حداقل ۸ نویسه).'); S.pw[id] = pw; }
export async function updateOrg(name, settings) { need('manage_org'); S.orgs[0].name = name; if (settings) S.orgs[0].settings = settings; }
export async function loadAudit() { need('manage_org'); return S.audit; }
export function subscribe(f) { listeners.push(f); return () => { listeners = listeners.filter((x) => x !== f); }; }

export async function backupAll(cb) { const o = { app: 'karrah-platform', created: new Date().toISOString(), tables: { tasks: S.tasks, profiles: S.profiles.map(({ id, name, username }) => ({ id, name, username })), projects: S.proj } }; cb?.('tasks', S.tasks.length); return o; }

S.inv = []; S.moves = [];
const invView = () => perms().includes('view_inventory') || perms().includes('manage_inventory');
export async function loadInventory() { if (!invView()) return []; return [...S.inv].sort((a, b) => a.name.localeCompare(b.name, 'fa')); }
export async function saveItem(it) { need('manage_inventory'); if (it.qty < 0) throw new Error('موجودی منفی مجاز نیست.'); if (S.inv.some((x) => x.id !== it.id && it.code && x.code === it.code)) throw new Error('این مورد قبلاً وجود دارد.');
  if (it.id) { const o = S.inv.find((x) => x.id === it.id); if (o.qty !== it.qty) S.moves.push({ id: S.moves.length + 1, item_id: o.id, delta: it.qty - o.qty, qty_after: it.qty, actor_id: S.session, at: new Date().toISOString() }); Object.assign(o, it); }
  else { const n = { ...it, id: uid() }; S.inv.push(n); if (n.qty) S.moves.push({ id: S.moves.length + 1, item_id: n.id, delta: n.qty, qty_after: n.qty, actor_id: S.session, at: new Date().toISOString() }); } emit('inventory_items'); }
export async function deleteItem(id) { need('manage_inventory'); S.inv = S.inv.filter((x) => x.id !== id); emit('inventory_items'); }
export async function loadMoves(id) { return S.moves.filter((m) => m.item_id === id).reverse(); }

// ───── اسناد پروژه ─────
const docManage = (pid) => { const pr = S.proj.find((x) => x.id === pid), p = cur(); return !!pr && (p.is_owner || pr.created_by === p.id || pr.lead_id === p.id || perms().includes('assign_tasks')); };
const docView = (pid) => docManage(pid) || S.dAcc.some((a) => a.project_id === pid && a.user_id === S.session);
export async function loadDocs() { return { docs: S.docs.filter((d) => docView(d.project_id)).map((d) => ({ ...d })), access: S.dAcc.filter((a) => a.user_id === S.session || docManage(a.project_id)).map((a) => ({ ...a })), reqs: S.dReq.filter((r) => r.requested_by === S.session || docManage(r.project_id)).map((r) => ({ ...r })).reverse() }; }
export async function uploadDoc(orgId, project_id, f) {
  if (!docManage(project_id)) throw new Error('اجازهٔ این کار را نداری.');
  if (!/^(image\/(jpeg|png|webp|gif)|application\/(pdf|zip)|text\/plain|application\/vnd\.openxmlformats-officedocument\.(word|spreadsheet)ml\.(document|sheet))$/.test(f.type)) throw new Error('نوع فایل مجاز نیست.');
  S.docs.push({ id: uid(), project_id, name: f.name, mime: f.type, size_bytes: f.size, path: 'mock/' + project_id + '/' + f.name, uploaded_by: S.session, created_at: new Date().toISOString() }); emit('project_docs');
}
export async function docUrl() { return 'about:blank'; }
export async function setDocAccess(pid, ids) {
  if (!docManage(pid)) throw new Error('اجازهٔ این کار را نداری.');
  const ok = new Set(S.tasks.filter((t) => t.project_id === pid && !t.unassigned).map((t) => t.assignee_id));
  S.dAcc = S.dAcc.filter((a) => a.project_id !== pid).concat([...new Set(ids)].filter((i) => ok.has(i)).map((user_id) => ({ project_id: pid, user_id }))); emit('project_docs');
}
export async function requestDocDelete(d) {
  const row = S.docs.find((x) => x.id === d.id); if (!row || !docManage(row.project_id)) throw new Error('اجازهٔ این کار را نداری.');
  const base = { id: uid(), project_id: row.project_id, doc_id: row.id, doc_name: row.name, doc_path: row.path, requested_by: S.session, created_at: new Date().toISOString() };
  if (cur().is_owner) { S.docs = S.docs.filter((x) => x.id !== row.id); S.dReq.push({ ...base, doc_id: null, status: 'approved', decided_by: S.session }); emit('project_docs'); return 'deleted'; }
  if (S.dReq.some((r) => r.doc_id === row.id && r.status === 'pending')) throw new Error('برای این سند درخواست در انتظار هست.');
  S.dReq.push({ ...base, status: 'pending' }); emit('project_docs'); return 'pending';
}
export async function decideDocDelete(r0, approve) {
  const r = S.dReq.find((x) => x.id === r0.id); if (!r || r.status !== 'pending' || r.requested_by === S.session || !(cur().is_owner || perms().includes('assign_tasks'))) throw new Error('اجازهٔ این کار را نداری.');
  r.status = approve ? 'approved' : 'rejected'; r.decided_by = S.session; if (approve) { S.docs = S.docs.filter((x) => x.id !== r.doc_id); r.doc_id = null; } emit('project_docs');
}
