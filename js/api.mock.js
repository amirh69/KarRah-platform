// نسخهٔ آزمایشی در حافظه (فقط برای تست رابط با ?mock=1) — هیچ ارتباطی با Supabase ندارد.
const uid = () => crypto.randomUUID();
const S = { session: null, orgs: [], profiles: [], roles: [], statuses: [], tasks: [], comments: [], audit: [], pw: {} };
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
  Object.assign(t, patch); log('tasks', 'UPDATE', patch); emit('tasks');
}
export async function deleteTask(id) { need('assign_tasks'); S.tasks = S.tasks.filter((t) => t.id !== id); emit('tasks'); }
export async function loadComments(id) { return S.comments.filter((c) => c.task_id === id); }
export async function addComment(task_id, body) { S.comments.push({ id: uid(), task_id, body, author_id: S.session, created_at: new Date().toISOString() }); emit('task_comments'); }
export const ATT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
export const ATT_MAX = 10 * 1024 * 1024;
S.atts = [];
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
S.proj = []; S.deps = [];
export async function loadProjects() { return S.proj; }
export async function saveProject(p) { need('assign_tasks'); if (p.id) Object.assign(S.proj.find((x) => x.id === p.id), p); else S.proj.push({ status: 'active', description: '', ...p, id: uid() }); emit('projects'); }
export async function deleteProject(id) { need('assign_tasks'); S.proj = S.proj.filter((p) => p.id !== id); S.tasks.forEach((t) => { if (t.project_id === id) t.project_id = null; }); emit('projects'); }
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
