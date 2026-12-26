// لایهٔ نازک روی Supabase. همهٔ توابع خطا را throw می‌کنند (Error با پیام فارسی).
import { SUPABASE_URL, SUPABASE_ANON_KEY, EMAIL_DOMAIN } from './config.js';

let sb = null;
let createClient = null;
const fail = (e) => { if (e) throw new Error(fa(e.message || String(e))); };
const ERR = [
  [/Invalid login credentials/i, 'نام کاربری، کد سازمان یا رمز اشتباه است.'],
  [/User already registered/i, 'این نام کاربری قبلاً ثبت شده است.'],
  [/Password should be at least/i, 'رمز عبور خیلی کوتاه است (حداقل ۸ نویسه).'],
  [/row-level security/i, 'اجازهٔ این کار را نداری.'],
  [/duplicate key/i, 'این مورد قبلاً وجود دارد.'],
  [/cross-organization/i, 'ارجاع به سازمان دیگر مجاز نیست.'],
  [/blocked by unfinished dependency/i, 'پیش‌نیازهای این وظیفه هنوز تأیید نشده‌اند.'],
  [/dependency cycle/i, 'این وابستگی حلقه می‌سازد.'],
];
function fa(m) { for (const [r, t] of ERR) if (r.test(m)) return t; return m; }
const emailOf = (slug, user) => `${user.trim().toLowerCase()}@${slug.trim().toLowerCase()}.${EMAIL_DOMAIN}`;

export async function init() {
  ({ createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm'));
  sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}
export async function slugAvailable(slug) { const { data, error } = await sb.rpc('org_slug_available', { p_slug: slug }); fail(error); return !!data; }
export async function signUpOrg({ orgName, slug, username, name, password }) {
  const { error } = await sb.auth.signUp({ email: emailOf(slug, username), password }); fail(error);
  const { error: e2 } = await sb.rpc('create_organization', { p_name: orgName, p_slug: slug, p_display_name: name }); fail(e2);
}
export async function signIn(slug, username, password) {
  const { error } = await sb.auth.signInWithPassword({ email: emailOf(slug, username), password }); fail(error);
}
export async function signOut() { await sb.auth.signOut(); }
export async function getSession() { const { data } = await sb.auth.getSession(); return data.session; }

export async function me() {
  const s = await getSession(); if (!s) return null;
  const { data: p, error } = await sb.from('profiles').select('*').eq('id', s.user.id).maybeSingle(); fail(error);
  if (!p || !p.active) return null;
  const { data: org } = await sb.from('organizations').select('*').eq('id', p.organization_id).single();
  let perms = [];
  if (p.is_owner) perms = ['manage_org', 'manage_team', 'manage_roles', 'manage_statuses', 'assign_tasks', 'approve_tasks', 'view_reports', 'manage_workflows', 'view_inventory', 'manage_inventory'];
  else if (p.role_id) { const { data: r } = await sb.from('roles').select('permissions').eq('id', p.role_id).maybeSingle(); perms = r?.permissions || []; }
  return { profile: p, org, perms };
}
export async function loadTeam() { const { data, error } = await sb.rpc('team_directory'); fail(error); return data; }
export async function loadStatuses() { const { data, error } = await sb.from('task_statuses').select('*').order('position'); fail(error); return data; }
export async function loadRoles() { const { data, error } = await sb.from('roles').select('*').order('created_at'); fail(error); return data; }
export async function loadTasks() { const { data, error } = await sb.from('tasks').select('*').order('created_at', { ascending: false }); fail(error); return data; }
export async function createTask(t) { const { data, error } = await sb.from('tasks').insert(t).select().single(); fail(error); return data; }
export async function updateTask(id, patch) { const { error } = await sb.from('tasks').update(patch).eq('id', id); fail(error); }
export async function deleteTask(id) { const { error } = await sb.from('tasks').delete().eq('id', id); fail(error); }
export async function loadComments(taskId) { const { data, error } = await sb.from('task_comments').select('*').eq('task_id', taskId).order('created_at'); fail(error); return data; }
export async function addComment(taskId, body) { const { error } = await sb.from('task_comments').insert({ task_id: taskId, body }); fail(error); }

export const ATT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
export const ATT_MAX = 10 * 1024 * 1024;
export async function loadAttachments(taskId) { const { data, error } = await sb.from('task_attachments').select('*').eq('task_id', taskId).order('created_at'); fail(error); return data; }
export async function addAttachment(orgId, taskId, file) {
  const ext = (file.name.match(/\.([A-Za-z0-9]{1,8})$/) || [, 'bin'])[1].toLowerCase();
  const path = `${orgId}/${taskId}/${crypto.randomUUID()}.${ext}`; // نام لاتین؛ نام اصلی در دیتابیس می‌ماند
  const { error } = await sb.storage.from('attachments').upload(path, file, { contentType: file.type, upsert: false }); fail(error);
  const { error: e2 } = await sb.from('task_attachments').insert({ task_id: taskId, file_name: file.name.slice(0, 200), mime: file.type, size_bytes: file.size, path });
  if (e2) { await sb.storage.from('attachments').remove([path]); fail(e2); }
}
export async function attachmentUrl(path) { const { data, error } = await sb.storage.from('attachments').createSignedUrl(path, 300); fail(error); return data.signedUrl; }
export async function deleteAttachment(att) { const { error } = await sb.from('task_attachments').delete().eq('id', att.id); fail(error); await sb.storage.from('attachments').remove([att.path]); }
export async function saveStatus(s) { const { error } = s.id ? await sb.from('task_statuses').update({ name: s.name, color: s.color, category: s.category, position: s.position }).eq('id', s.id) : await sb.from('task_statuses').insert({ name: s.name, color: s.color, category: s.category, position: s.position }); fail(error); }
export async function deleteStatus(id) { const { error } = await sb.from('task_statuses').delete().eq('id', id); fail(error); }
export async function saveRole(r) { const { error } = r.id ? await sb.from('roles').update({ name: r.name, permissions: r.permissions }).eq('id', r.id) : await sb.from('roles').insert({ name: r.name, permissions: r.permissions }); fail(error); }
export async function deleteRole(id) { const { error } = await sb.from('roles').delete().eq('id', id); fail(error); }

// عضو جدید: حساب با کلاینت دوم (بدون ذخیرهٔ نشست) ساخته می‌شود تا نشست مدیر نپرد
export async function addMember(slug, { username, name, password, parent, role }) {
  const sb2 = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb2.auth.signUp({ email: emailOf(slug, username), password }); fail(error);
  const uid = data.user?.id; if (!uid) throw new Error('ساخت حساب ناموفق بود.');
  const { error: e2 } = await sb.rpc('add_member', { p_uid: uid, p_name: name, p_parent: parent || null, p_role: role || null }); fail(e2);
}
export async function setMember(uid, { name, parent, role, active }) { const { error } = await sb.rpc('set_member', { p_uid: uid, p_name: name, p_parent: parent || null, p_role: role || null, p_active: active }); fail(error); }
export async function resetPassword(uid, pw) { const { error } = await sb.rpc('reset_member_password', { p_uid: uid, p_password: pw }); fail(error); }
export async function updateOrg(name, settings = {}) { const { error } = await sb.rpc('update_org_settings', { p_name: name, p_settings: settings }); fail(error); }
export async function loadAudit() { const { data, error } = await sb.from('audit_logs').select('*').order('at', { ascending: false }).limit(100); fail(error); return data; }

// ───── پشتیبان‌گیری (JSON، فقط چیزی که RLS به این کاربر نشان می‌دهد) ─────
export async function backupAll(onProgress) {
  const names = ['inventory_items', 'inventory_moves', 'organizations', 'profiles', 'roles', 'task_statuses', 'projects', 'project_delete_requests', 'project_docs', 'project_doc_access', 'doc_delete_requests', 'project_needs', 'requests', 'tasks', 'task_deps', 'task_comments', 'task_attachments', 'workflows', 'workflow_stages', 'workflow_transitions', 'workflow_instances', 'workflow_history', 'audit_logs'];
  const out = { app: 'karrah-platform', created: new Date().toISOString(), note: 'حساب‌های ورود (رمزها) در Supabase Auth هستند و در این فایل نیستند؛ خود فایل‌های پیوست هم نیستند، فقط نام و مسیرشان.', tables: {} };
  for (const n of names) {
    const rows = []; let from = 0;
    for (;;) { const { data, error } = await sb.from(n).select('*').range(from, from + 999); if (error) { out.tables[n] = { error: error.message }; break; } rows.push(...data); if (data.length < 1000) break; from += 1000; }
    if (!out.tables[n]) out.tables[n] = rows; onProgress?.(n, rows.length);
  }
  return out;
}

// ───── انبار ─────
export async function loadInventory() { const { data, error } = await sb.from('inventory_items').select('*').order('name'); fail(error); return data; }
export async function saveItem(it) { const row = { code: it.code || '', name: it.name, category: it.category || '', unit: it.unit || '', qty: it.qty, location: it.location || '', note: it.note || '' }; const { error } = it.id ? await sb.from('inventory_items').update(row).eq('id', it.id) : await sb.from('inventory_items').insert(row); fail(error); }
export async function deleteItem(id) { const { error } = await sb.from('inventory_items').delete().eq('id', id); fail(error); }
export async function loadMoves(itemId) { const { data, error } = await sb.from('inventory_moves').select('*').eq('item_id', itemId).order('id', { ascending: false }).limit(50); fail(error); return data; }

// ───── پروژه‌ها و وابستگی ─────
export async function loadProjects() { const { data, error } = await sb.from('projects').select('*').order('created_at'); fail(error); return data; }
export async function saveProject(p) { const row = { name: p.name, description: p.description || '', lead_id: p.lead_id || null, kind: p.kind || null, fields: p.fields || {} }; const { error } = p.id ? await sb.from('projects').update(row).eq('id', p.id) : await sb.from('projects').insert(row); fail(error); }
export async function loadNeeds() { const { data, error } = await sb.from('project_needs').select('*').order('created_at'); fail(error); return data; }
export async function needsStatus() { const { data, error } = await sb.rpc('needs_status'); fail(error); return data || []; }
export async function saveNeed(n) { const row = { project_id: n.project_id, kind: n.kind, name: n.name, qty: n.qty, unit: n.unit || '' }; const { error } = n.id ? await sb.from('project_needs').update(row).eq('id', n.id) : await sb.from('project_needs').insert(row); fail(error); }
export async function deleteNeed(id) { const { error } = await sb.from('project_needs').delete().eq('id', id); fail(error); }
export async function loadRequests() { const { data, error } = await sb.from('requests').select('*').order('created_at', { ascending: false }); fail(error); return data; }
export async function createRequest(r) { const { error } = await sb.from('requests').insert({ kind: r.kind, title: r.title, note: r.note || '', recipient_id: r.recipient_id, project_id: r.project_id || null, blocks_task_id: r.blocks_task_id || null }); fail(error); }
export async function decideRequest(id, accept, reason) { const { error } = await sb.rpc('decide_request', { p_request: id, p_accept: accept, p_reason: reason || '' }); fail(error); }
export async function deleteRequest(id) { const { error } = await sb.from('requests').delete().eq('id', id); fail(error); }
export async function loadDeleteRequests() { const { data, error } = await sb.from('project_delete_requests').select('*').order('created_at', { ascending: false }); fail(error); return data; }
export async function requestProjectDelete(id) { const { data, error } = await sb.rpc('project_request_delete', { pid: id }); fail(error); return data; }
export async function decideProjectDelete(rid, approve) { const { error } = await sb.rpc('project_decide_delete', { rid, approve }); fail(error); }
export async function restoreProject(id, lead) { const { error } = await sb.rpc('project_restore', { pid: id, new_lead: lead || null }); fail(error); }
export async function loadDeps() { const { data, error } = await sb.from('task_deps').select('task_id,depends_on_id'); fail(error); return data; }
export async function addDep(taskId, dependsOn) { const { error } = await sb.from('task_deps').insert({ task_id: taskId, depends_on_id: dependsOn }); fail(error); }
export async function removeDep(taskId, dependsOn) { const { error } = await sb.from('task_deps').delete().eq('task_id', taskId).eq('depends_on_id', dependsOn); fail(error); }

// ───── فرایندها ─────
export async function loadWorkflows() {
  const [w, s, t] = await Promise.all([sb.from('workflows').select('*').order('created_at'), sb.from('workflow_stages').select('*').order('position'), sb.from('workflow_transitions').select('*')]);
  fail(w.error || s.error || t.error); return { workflows: w.data, stages: s.data, transitions: t.data };
}
export async function saveWorkflow(w) { const { error } = w.id ? await sb.from('workflows').update({ name: w.name, description: w.description || '' }).eq('id', w.id) : await sb.from('workflows').insert({ name: w.name, description: w.description || '' }); fail(error); }
export async function deleteWorkflow(id) { const { error } = await sb.from('workflows').delete().eq('id', id); fail(error); }
export async function setWorkflowActive(id, active) { const { error } = await sb.from('workflows').update({ active }).eq('id', id); fail(error); }
export async function workflowProblems(id) { const { data, error } = await sb.rpc('workflow_problems', { p_wf: id }); fail(error); return data || []; }
export async function saveStage(st) { const row = { name: st.name, position: st.position ?? 0, owner_id: st.owner_id || null, owner_role_id: st.owner_role_id || null, is_start: !!st.is_start, is_end: !!st.is_end }; const { error } = st.id ? await sb.from('workflow_stages').update(row).eq('id', st.id) : await sb.from('workflow_stages').insert({ ...row, workflow_id: st.workflow_id }); fail(error); }
export async function deleteStage(id) { const { error } = await sb.from('workflow_stages').delete().eq('id', id); fail(error); }
export async function saveTransition(t) { const { error } = await sb.from('workflow_transitions').insert({ workflow_id: t.workflow_id, from_stage_id: t.from_stage_id, to_stage_id: t.to_stage_id, label: t.label }); fail(error); }
export async function deleteTransition(id) { const { error } = await sb.from('workflow_transitions').delete().eq('id', id); fail(error); }
export async function loadInstances() { const { data, error } = await sb.from('workflow_instances').select('*').order('started_at', { ascending: false }); fail(error); return data; }
export async function loadHistory(id) { const { data, error } = await sb.from('workflow_history').select('*').eq('instance_id', id).order('id'); fail(error); return data; }
export async function startWorkflow(wf, title) { const { data, error } = await sb.rpc('start_workflow', { p_workflow: wf, p_title: title, p_data: {} }); fail(error); return data; }
export async function advance(inst, tr, note) { const { error } = await sb.rpc('advance_instance', { p_instance: inst, p_transition: tr, p_note: note || '' }); fail(error); }
export async function cancelInstance(inst, note) { const { error } = await sb.rpc('cancel_instance', { p_instance: inst, p_note: note || '' }); fail(error); }

export function subscribe(onChange) {
  const ch = sb.channel('karrah');
  for (const t of ['tasks', 'task_statuses', 'roles', 'profiles', 'task_comments', 'workflows', 'workflow_stages', 'workflow_transitions', 'workflow_instances', 'projects', 'project_delete_requests', 'project_docs', 'project_doc_access', 'doc_delete_requests', 'project_needs', 'requests', 'task_deps', 'inventory_items']) ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => onChange(t));
  ch.subscribe(); return () => sb.removeChannel(ch);
}

// ───── اسناد پروژه (سطل خصوصی project_docs؛ مسیر <سازمان>/<پروژه>/<uuid>.<پسوند>) ─────
export async function loadDocs() {
  const [a, b, c] = await Promise.all([sb.from('project_docs').select('*').order('created_at', { ascending: false }), sb.from('project_doc_access').select('*'), sb.from('doc_delete_requests').select('*').order('created_at', { ascending: false })]);
  fail(a.error); fail(b.error); fail(c.error); return { docs: a.data, access: b.data, reqs: c.data };
}
export async function uploadDoc(orgId, projectId, file) {
  const ext = (file.name.match(/\.([A-Za-z0-9]{1,8})$/) || [, 'bin'])[1].toLowerCase();
  const path = `${orgId}/${projectId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from('project_docs').upload(path, file, { contentType: file.type, upsert: false }); fail(error);
  const { error: e2 } = await sb.from('project_docs').insert({ project_id: projectId, name: file.name.slice(0, 200), mime: file.type, size_bytes: file.size, path });
  if (e2) { await sb.storage.from('project_docs').remove([path]); fail(e2); }
}
export async function docUrl(path) { const { data, error } = await sb.storage.from('project_docs').createSignedUrl(path, 300); fail(error); return data.signedUrl; }
export async function setDocAccess(pid, ids) { const { error } = await sb.rpc('doc_access_set', { pid, ids }); fail(error); }
export async function requestDocDelete(d) { const { data, error } = await sb.rpc('doc_request_delete', { did: d.id }); fail(error); if (data === 'deleted') await sb.storage.from('project_docs').remove([d.path]); return data; }
export async function decideDocDelete(r, approve) { const { error } = await sb.rpc('doc_decide_delete', { rid: r.id, approve }); fail(error); if (approve && r.doc_path) await sb.storage.from('project_docs').remove([r.doc_path]); }
