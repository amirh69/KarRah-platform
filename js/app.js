import { isoToJalali, jalaliToIso, toFa, toEn, dateTimeFa, todayIso } from './jalali.js';
const MOCK = new URLSearchParams(location.search).has('mock');
const api = await import(MOCK ? './api.mock.js' : './api.js');

const PERMS = { manage_org: 'مدیریت سازمان و دیدن گزارش تغییرات', manage_team: 'مدیریت تیم', manage_roles: 'مدیریت نقش‌ها', manage_statuses: 'مدیریت وضعیت‌ها', assign_tasks: 'ساخت و واگذاری وظیفه', approve_tasks: 'تأیید/ردّ وظیفه', view_reports: 'دیدن گزارش‌ها', manage_workflows: 'طراحی فرایندها', view_inventory: 'دیدن انبار', manage_inventory: 'مدیریت انبار' };
const CATS = { todo: 'شروع نشده', active: 'در جریان', review: 'در انتظار بررسی', done: 'تأییدشده', rejected: 'ردشده' };
const S = { inv: [], invCat: '', invQ: '', projects: [], deps: [], projFilter: '', wf: { workflows: [], stages: [], transitions: [] }, inst: [], me: null, team: [], statuses: [], roles: [], tasks: [], tab: 'tasks', view: 'board', filter: 'all', auth: 'login', unsub: null };

// ---------- ابزار DOM (فقط textContent → امن در برابر XSS) ----------
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
const $app = document.getElementById('app');
function toast(msg, err) { const t = document.getElementById('toast'); const d = h('div', { class: err ? 'err' : '' }, msg); t.append(d); setTimeout(() => d.remove(), 3500); }
async function run(fn, okMsg) { try { const r = await fn(); if (okMsg) toast(okMsg); return r ?? true; } catch (e) { toast(e.message || 'خطا', true); return false; } }
const can = (p) => S.me.perms.includes(p);
const byId = (a, id) => a.find((x) => x.id === id);
const nameOf = (id) => byId(S.team, id)?.name || '—';
const stOf = (id) => byId(S.statuses, id);

function modal(build) {
  const d = h('dialog'); const close = () => { d.close(); d.remove(); };
  d.append(h('div', { class: 'dlg' }, build(close))); document.body.append(d);
  d.addEventListener('cancel', () => setTimeout(() => d.remove())); d.showModal(); return close;
}
const field = (label, input, hint) => h('div', {}, h('label', {}, label), input, hint ? h('div', { class: 'hint' }, hint) : null);

// ---------- ورود / ثبت‌نام ----------
function renderAuth() {
  const reg = S.auth === 'register';
  const slug = h('input', { dir: 'ltr', placeholder: 'مثلاً: atelier', autocomplete: 'organization', required: true });
  const user = h('input', { dir: 'ltr', placeholder: 'مثلاً: amir', autocomplete: 'username', required: true });
  const pass = h('input', { type: 'password', dir: 'ltr', autocomplete: reg ? 'new-password' : 'current-password', required: true });
  const org = h('input', { placeholder: 'نام سازمان یا گروه' });
  const name = h('input', { placeholder: 'نام و نام خانوادگی' });
  const sh = h('div', { class: 'hint' }); let t;
  slug.addEventListener('input', () => {
    slug.value = slug.value.toLowerCase(); if (!reg) return; clearTimeout(t); const v = slug.value;
    if (!/^[a-z0-9][a-z0-9-]{0,26}[a-z0-9]$/.test(v)) { sh.className = 'hint bad'; sh.textContent = v ? 'کد باید ۲ تا ۲۸ نویسهٔ لاتین/عدد/خط‌تیره باشد.' : ''; return; }
    t = setTimeout(async () => { const ok = await api.slugAvailable(v).catch(() => null); if (slug.value !== v) return; sh.className = 'hint ' + (ok ? 'ok' : 'bad'); sh.textContent = ok == null ? '' : ok ? 'این کد آزاد است.' : 'این کد قبلاً گرفته شده.'; }, 350);
  });
  const form = h('form', { class: 'auth-box', onsubmit: async (e) => {
    e.preventDefault(); const btn = form.querySelector('.btn.block'); btn.disabled = true;
    const ok = await run(async () => {
      if (reg) { if (!/^[a-z0-9._-]{2,30}$/.test(user.value)) throw new Error('نام کاربری فقط لاتین/عدد و . _ - (۲ تا ۳۰ نویسه).'); await api.signUpOrg({ orgName: org.value.trim(), slug: slug.value, username: user.value, name: name.value.trim(), password: pass.value }); }
      else await api.signIn(slug.value, user.value, pass.value);
    });
    btn.disabled = false; if (ok) boot();
  } },
    h('h1', {}, 'کارراه'), h('p', { class: 'sub' }, 'مدیریت کار و تیم، مخصوص سازمان خودت'),
    h('div', { class: 'seg' }, h('button', { type: 'button', class: reg ? '' : 'on', onclick: () => { S.auth = 'login'; renderAuth(); } }, 'ورود'), h('button', { type: 'button', class: reg ? 'on' : '', onclick: () => { S.auth = 'register'; renderAuth(); } }, 'ساخت سازمان جدید')),
    reg ? field('نام سازمان', org) : null,
    field('کد سازمان', slug, reg ? null : 'همان کدی که مدیر سازمان به تو داده'), reg ? sh : null,
    reg ? field('نام شما', name) : null,
    field('نام کاربری', user), field('رمز عبور', pass, reg ? 'حداقل ۸ نویسه' : null),
    h('button', { class: 'btn block', type: 'submit' }, reg ? 'ساخت سازمان' : 'ورود'));
  $app.replaceChildren(h('div', { class: 'auth' }, form));
}

// ---------- پوسته ----------
const TABS = () => [['tasks', 'وظایف', true], ['projects', 'پروژه‌ها', true], ['inventory', 'انبار', can('view_inventory') || can('manage_inventory')], ['stats', 'آمار', true], ['flows', 'فرایندها', true], ['team', 'تیم', true], ['settings', 'تنظیمات', can('manage_statuses') || can('manage_roles') || can('manage_org')], ['audit', 'گزارش تغییرات', can('manage_org')]].filter((x) => x[2]);
function renderShell() {
  const tabs = TABS(); if (!tabs.some((t) => t[0] === S.tab)) S.tab = 'tasks';
  const main = h('main'); const view = { tasks: tasksView, inventory: inventoryView, projects: projectsView, stats: statsView, flows: flowsView, team: teamView, settings: settingsView, audit: auditView }[S.tab];
  $app.replaceChildren(
    h('header', { class: 'top' }, h('span', { class: 'org' }, S.me.org.name), h('span', { class: 'sp' }), h('span', { class: 'who' }, S.me.profile.name), h('button', { class: 'btn ghost sm', onclick: async () => { S.unsub?.(); await api.signOut(); S.me = null; S.auth = 'login'; renderAuth(); } }, 'خروج')),
    h('nav', { class: 'tabs' }, tabs.map(([k, l]) => h('button', { class: S.tab === k ? 'on' : '', onclick: () => { S.tab = k; renderShell(); } }, l))), main);
  Promise.resolve(view(main)).catch((e) => toast(e.message, true));
}
async function reload(which) {
  const jobs = { tasks: async () => (S.tasks = await api.loadTasks()), task_statuses: async () => (S.statuses = await api.loadStatuses()), roles: async () => (S.roles = await api.loadRoles()), profiles: async () => (S.team = await api.loadTeam()), workflows: async () => (S.wf = await api.loadWorkflows()), workflow_stages: async () => (S.wf = await api.loadWorkflows()), workflow_transitions: async () => (S.wf = await api.loadWorkflows()), workflow_instances: async () => (S.inst = await api.loadInstances()), projects: async () => (S.projects = await api.loadProjects()), task_deps: async () => (S.deps = await api.loadDeps()), inventory_items: async () => (S.inv = await api.loadInventory()) };
  await Promise.all((which ? [which] : ['tasks', 'task_statuses', 'roles', 'profiles', 'workflows', 'workflow_instances', 'projects', 'task_deps', 'inventory_items']).filter((k) => jobs[k]).map((k) => jobs[k]()));
}
let rt; function liveRefresh(t) { clearTimeout(rt); rt = setTimeout(async () => { if (!S.me || document.querySelector('dialog[open]')) return; await reload(t); renderShell(); }, 250); }
const applyTheme = () => { const hue = S.me?.org?.settings?.accent_h; document.documentElement.style.setProperty('--bh', Number.isInteger(hue) ? hue : 197); };
async function boot() {
  await api.init();
  const me = await api.me(); if (!me) { renderAuth(); return; }
  S.me = me; S.auth = 'login'; applyTheme(); await reload(); renderShell(); S.unsub?.(); S.unsub = api.subscribe(liveRefresh);
}

// ---------- وظایف ----------
const isLate = (t) => t.due_date && t.due_date < todayIso() && !['done', 'rejected'].includes(stOf(t.status_id)?.category);
const blockedBy = (t) => S.deps.filter((d) => d.task_id === t.id).map((d) => byId(S.tasks, d.depends_on_id)).filter((p) => p && stOf(p.status_id)?.category !== 'done');
function taskCard(t) {
  const st = stOf(t.status_id);
  return h('div', { class: 'card', style: `--c:${st?.color || '#888'}`, tabIndex: 0, onclick: () => openTask(t), onkeydown: (e) => e.key === 'Enter' && openTask(t) },
    h('div', { class: 't' }, t.title), h('div', { class: 'm' }, t.project_id ? h('span', {}, '📁 ' + (byId(S.projects, t.project_id)?.name || '')) : null, h('span', {}, '👤 ' + nameOf(t.assignee_id)), blockedBy(t).length ? h('span', { class: 'late' }, '⛓ منتظر پیش‌نیاز') : null, t.due_date ? h('span', { class: isLate(t) ? 'late' : '' }, '📅 ' + isoToJalali(t.due_date) + (isLate(t) ? ' (دیرکرد)' : '')) : null));
}
function tasksView(main) {
  const mine = S.me.profile.id; let list = S.tasks;
  if (S.filter === 'mine') list = list.filter((t) => t.assignee_id === mine);
  if (S.filter === 'late') list = list.filter(isLate);
  if (S.projFilter) list = list.filter((t) => t.project_id === S.projFilter);
  const bar = h('div', { class: 'bar' },
    h('div', { class: 'seg', style: 'margin:0' }, [['board', 'کانبان'], ['list', 'فهرست']].map(([k, l]) => h('button', { class: S.view === k ? 'on' : '', onclick: () => { S.view = k; renderShell(); } }, l))),
    h('select', { 'aria-label': 'فیلتر', onchange: (e) => { S.filter = e.target.value; renderShell(); } }, [['all', 'همهٔ وظایف'], ['mine', 'وظایف من'], ['late', 'دیرکرددار']].map(([v, l]) => h('option', { value: v, selected: S.filter === v }, l))),
    S.projects.length ? h('select', { 'aria-label': 'پروژه', onchange: (e) => { S.projFilter = e.target.value; renderShell(); } }, h('option', { value: '' }, 'همهٔ پروژه‌ها'), S.projects.map((p) => h('option', { value: p.id, selected: S.projFilter === p.id }, p.name))) : null,
    h('span', { class: 'sp' }), can('assign_tasks') ? h('button', { class: 'btn', onclick: () => openTask(null) }, '+ وظیفهٔ جدید') : null);
  let body;
  if (!list.length) body = h('div', { class: 'empty' }, S.tasks.length ? 'وظیفه‌ای با این فیلتر نیست.' : 'هنوز وظیفه‌ای نیست.' + (can('assign_tasks') ? ' با «وظیفهٔ جدید» شروع کن.' : ''));
  else if (S.view === 'board') body = h('div', { class: 'board' }, S.statuses.map((s) => { const ts = list.filter((t) => t.status_id === s.id); return h('section', { class: 'col' }, h('h3', {}, h('span', { class: 'dot', style: `background:${s.color}` }), s.name, h('span', { class: 'cnt' }, toFa(ts.length))), ts.map(taskCard)); }));
  else body = h('table', { class: 'list' }, h('thead', {}, h('tr', {}, ['عنوان', 'مسئول', 'وضعیت', 'سررسید'].map((x, i) => h('th', { class: i === 1 ? 'hide-s' : '' }, x)))),
    h('tbody', {}, list.map((t) => { const s = stOf(t.status_id); return h('tr', { class: 'row', tabIndex: 0, onclick: () => openTask(t) }, h('td', {}, t.title), h('td', { class: 'hide-s' }, nameOf(t.assignee_id)), h('td', {}, h('span', { class: 'pill' }, h('span', { class: 'dot', style: `background:${s?.color}` }), s?.name)), h('td', { class: isLate(t) ? 'late' : '' }, isoToJalali(t.due_date) || '—')); })));
  main.replaceChildren(bar, body);
}
function openTask(t) {
  const isNew = !t, me = S.me.profile.id, manager = can('assign_tasks');
  const editable = manager; // فیلدهای محتوایی فقط با assign_tasks
  const title = h('input', { value: t?.title || '', disabled: !editable, maxLength: 200 });
  const note = h('textarea', { value: t?.note || '', disabled: !editable });
  const active = S.team.filter((m) => m.active);
  const asg = h('select', { disabled: !editable }, active.map((m) => h('option', { value: m.id, selected: (t?.assignee_id || me) === m.id }, m.name)));
  const due = h('input', { dir: 'ltr', placeholder: 'مثلاً ۱۴۰۵/۰۹/۳۰', value: isoToJalali(t?.due_date), disabled: !editable });
  const allowed = (s) => manager ? (!['done', 'rejected'].includes(s.category) || can('approve_tasks')) : ['todo', 'active', 'review'].includes(s.category);
  const canSetStatus = !isNew && (manager || t.assignee_id === me);
  const stSel = h('select', { disabled: !canSetStatus && !isNew }, S.statuses.map((s) => h('option', { value: s.id, selected: (t?.status_id || S.statuses.find((x) => x.is_default)?.id) === s.id, disabled: !allowed(s) && s.id !== t?.status_id }, s.name)));
  const defs = S.me.org.settings?.task_fields || []; const fv = { ...(t?.fields || {}) };
  const fInputs = defs.map((d) => {
    const v = fv[d.key] ?? '';
    const el = d.type === 'select' ? h('select', { disabled: !editable }, h('option', { value: '' }, '—'), (d.options || []).map((o) => h('option', { value: o, selected: v === o }, o)))
      : d.type === 'date' ? h('input', { dir: 'ltr', placeholder: 'مثلاً ۱۴۰۵/۰۹/۳۰', value: isoToJalali(v), disabled: !editable })
      : h('input', { type: d.type === 'number' ? 'number' : 'text', dir: d.type === 'number' ? 'ltr' : undefined, value: v, disabled: !editable });
    return { d, el };
  });
  const attBox = h('div'); const fileIn = h('input', { type: 'file', multiple: true, accept: api.ATT_TYPES.join(','), class: 'hidden' });
  const fmtSize = (n) => (n > 1048576 ? toFa((n / 1048576).toFixed(1)) + ' مگابایت' : toFa(Math.max(1, Math.round(n / 1024))) + ' کیلوبایت');
  const loadA = async () => { if (isNew) return; const as = await api.loadAttachments(t.id);
    attBox.replaceChildren(...(as.length ? as.map((a) => h('div', { class: 'erow' },
      h('a', { href: '#', onclick: async (e) => { e.preventDefault(); const u = await api.attachmentUrl(a.path).catch((x) => toast(x.message, true)); if (u) window.open(u, '_blank', 'noopener'); } }, '📎 ' + a.file_name), h('span', { class: 'hint' }, fmtSize(a.size_bytes)), h('span', { style: 'flex:1' }),
      (a.uploaded_by === me || manager) ? h('button', { class: 'btn ghost sm', onclick: async () => { if (confirm('پیوست حذف شود؟') && await run(() => api.deleteAttachment(a), 'حذف شد.')) loadA(); } }, 'حذف') : null)) : [h('div', { class: 'hint' }, 'پیوستی نیست.')])); };
  fileIn.addEventListener('change', async () => { for (const f of fileIn.files) {
    if (!api.ATT_TYPES.includes(f.type)) { toast(`نوع فایل «${f.name}» مجاز نیست (تصویر، PDF، متن، Word، Excel).`, true); continue; }
    if (f.size > api.ATT_MAX) { toast(`«${f.name}» بزرگ‌تر از ۱۰ مگابایت است.`, true); continue; }
    await run(() => api.addAttachment(S.me.org.id, t.id, f), 'بارگذاری شد.'); } fileIn.value = ''; loadA(); });
  const proj = h('select', { disabled: !editable }, h('option', { value: '' }, '— بدون پروژه —'), S.projects.filter((p) => p.status === 'active' || p.id === t?.project_id).map((p) => h('option', { value: p.id, selected: t?.project_id === p.id }, p.name)));
  if (isNew && S.projFilter) proj.value = S.projFilter;
  const depBox = h('div');
  const drawDeps = () => { if (isNew) return; const mine = S.deps.filter((d) => d.task_id === t.id);
    const cand = S.tasks.filter((x) => x.id !== t.id && !mine.some((d) => d.depends_on_id === x.id));
    const sel = h('select', { 'aria-label': 'پیش‌نیاز' }, cand.map((x) => h('option', { value: x.id }, x.title)));
    depBox.replaceChildren(...(mine.length ? mine.map((d) => { const p = byId(S.tasks, d.depends_on_id); const fin = stOf(p?.status_id)?.category === 'done'; return h('div', { class: 'erow' }, h('span', { style: 'flex:1' }, (fin ? '✅ ' : '⏳ ') + (p?.title || '(نادیدنی)')), manager ? h('button', { class: 'btn ghost sm', onclick: async () => { if (await run(() => api.removeDep(t.id, d.depends_on_id))) { await reload('task_deps'); drawDeps(); } } }, 'حذف') : null); }) : [h('div', { class: 'hint' }, 'پیش‌نیازی ندارد.')]),
      manager && cand.length ? h('div', { class: 'erow' }, sel, h('button', { class: 'btn ghost sm', onclick: async () => { if (await run(() => api.addDep(t.id, sel.value))) { await reload('task_deps'); drawDeps(); } } }, '+ پیش‌نیاز')) : null); };
  drawDeps();
  const cm = h('div'); const cin = h('input', { placeholder: 'نظر بنویس…' });
  const loadC = async () => { if (isNew) return; const cs = await api.loadComments(t.id); cm.replaceChildren(...cs.map((c) => h('div', { class: 'cm' }, h('div', { class: 'by' }, nameOf(c.author_id) + ' · ' + dateTimeFa(c.created_at)), c.body))); };
  modal((close) => {
    loadC(); loadA();
    return [h('h2', {}, isNew ? 'وظیفهٔ جدید' : 'وظیفه'),
      field('عنوان', title), field('توضیح', note),
      h('div', { class: 'row2' }, field('مسئول', asg), field('وضعیت', stSel)), field('پروژه', proj),
      field('سررسید (شمسی)', due, 'قالب: سال/ماه/روز'),
      fInputs.length ? h('div', { class: 'row2' }, fInputs.map(({ d, el }) => field(d.label, el))) : null,
      h('div', { class: 'acts' },
        (editable || canSetStatus) ? h('button', { class: 'btn', onclick: async () => {
          const patch = {};
          if (editable) { if (!title.value.trim()) return toast('عنوان لازم است.', true); let iso = null; if (due.value.trim()) { iso = jalaliToIso(due.value); if (!iso) return toast('تاریخ معتبر نیست (مثلاً ۱۴۰۵/۰۹/۳۰).', true); } Object.assign(patch, { title: title.value.trim(), note: note.value, assignee_id: asg.value, due_date: iso, project_id: proj.value || null });
            const nf = { ...fv };
            for (const { d, el } of fInputs) { let v = el.value.trim(); if (d.type === 'date' && v) { v = jalaliToIso(v); if (!v) return toast(`تاریخ «${d.label}» معتبر نیست.`, true); } if (d.type === 'number' && v !== '') v = Number(v); if (v === '') delete nf[d.key]; else nf[d.key] = v; }
            patch.fields = nf; }
          if (!isNew && stSel.value !== t.status_id) patch.status_id = stSel.value;
          if (isNew) { if (stSel.value) patch.status_id = stSel.value; }
          const ok = await run(() => isNew ? api.createTask(patch) : api.updateTask(t.id, editable ? patch : { status_id: patch.status_id }), 'ذخیره شد.');
          if (ok) { close(); await reload('tasks'); renderShell(); }
        } }, 'ذخیره') : null,
        h('button', { class: 'btn ghost', onclick: close }, 'بستن'), h('span', { class: 'sp' }),
        (!isNew && manager) ? h('button', { class: 'btn danger', onclick: async () => { if (!confirm('این وظیفه حذف شود؟')) return; if (await run(() => api.deleteTask(t.id), 'حذف شد.')) { close(); await reload('tasks'); renderShell(); } } }, 'حذف') : null),
      isNew ? null : [h('h2', { style: 'margin-top:18px;font-size:1.05rem' }, 'پیش‌نیازها'), depBox, h('h2', { style: 'margin-top:18px;font-size:1.05rem' }, 'پیوست‌ها'), attBox, fileIn, h('button', { class: 'btn ghost sm', onclick: () => fileIn.click() }, '+ افزودن فایل'),
        h('h2', { style: 'margin-top:18px;font-size:1.05rem' }, 'نظرها'), cm, h('div', { class: 'erow', style: 'margin-top:8px' }, cin, h('button', { class: 'btn sm', onclick: async () => { const v = cin.value.trim(); if (!v) return; if (await run(() => api.addComment(t.id, v))) { cin.value = ''; loadC(); } } }, 'ارسال'))]];
  });
}

// ---------- تیم ----------
function teamView(main) {
  const kids = (pid) => S.team.filter((m) => (m.parent_id || null) === pid);
  const ids = new Set(S.team.map((m) => m.id));
  const roots = S.team.filter((m) => !m.parent_id || !ids.has(m.parent_id));
  const node = (m, seen = new Set()) => {
    if (seen.has(m.id)) return null; seen.add(m.id); const ch = kids(m.id).map((c) => node(c, seen)).filter(Boolean);
    return h('li', {}, h('div', { class: 'node' + (m.active ? '' : ' off') }, h('span', { class: 'nm' }, m.name), h('span', { class: 'sub' }, [m.role_name, '@' + m.username, m.active ? null : 'غیرفعال'].filter(Boolean).join(' · ')), h('span', { class: 'sp' }),
      can('manage_team') ? [h('button', { class: 'btn ghost sm', onclick: () => memberDlg(m) }, 'ویرایش'), h('button', { class: 'btn ghost sm', onclick: () => pwDlg(m) }, 'رمز جدید')] : null), ch.length ? h('ul', {}, ch) : null);
  };
  main.replaceChildren(h('div', { class: 'bar' }, h('h2', { style: 'margin:0' }, 'ساختار تیم'), h('span', { class: 'sp' }), can('manage_team') ? h('button', { class: 'btn', onclick: () => memberDlg(null) }, '+ عضو جدید') : null),
    h('div', { class: 'tree' }, h('ul', {}, roots.map((r) => node(r)))));
}
function memberDlg(m) {
  const isNew = !m;
  const name = h('input', { value: m?.name || '' });
  const user = h('input', { dir: 'ltr', value: m?.username || '', disabled: !isNew, placeholder: 'latin-only' });
  const pw = h('input', { type: 'password', dir: 'ltr', autocomplete: 'new-password' });
  const role = h('select', {}, h('option', { value: '' }, '— بدون نقش —'), S.roles.map((r) => h('option', { value: r.id, selected: m && r.name === m.role_name }, r.name)));
  const par = h('select', {}, h('option', { value: '' }, '— بدون مدیر مستقیم —'), S.team.filter((x) => x.active && x.id !== m?.id).map((x) => h('option', { value: x.id, selected: m?.parent_id === x.id }, x.name)));
  if (isNew) par.value = S.me.profile.id;
  const act = h('input', { type: 'checkbox', checked: m ? m.active : true, style: 'width:auto;min-height:0' });
  modal((close) => [h('h2', {}, isNew ? 'عضو جدید' : 'ویرایش عضو'), field('نام', name), field('نام کاربری', user, isNew ? 'فقط حروف لاتین، عدد و . _ -' : null), isNew ? field('رمز اولیه', pw, 'حداقل ۸ نویسه — به خود عضو بده') : null,
    h('div', { class: 'row2' }, field('نقش', role), field('مدیر مستقیم', par)),
    isNew ? null : h('label', { style: 'display:flex;gap:8px;align-items:center;color:var(--ink)' }, act, 'فعال'),
    h('div', { class: 'acts' }, h('button', { class: 'btn', onclick: async () => {
      if (!name.value.trim()) return toast('نام لازم است.', true);
      const ok = await run(() => { if (isNew) { if (!/^[a-z0-9._-]{2,30}$/.test(user.value)) throw new Error('نام کاربری معتبر نیست.'); return api.addMember(S.me.org.slug, { username: user.value, name: name.value.trim(), password: pw.value, parent: par.value, role: role.value }); } return api.setMember(m.id, { name: name.value.trim(), parent: par.value, role: role.value, active: act.checked }); }, 'ذخیره شد.');
      if (ok) { close(); await reload(); renderShell(); }
    } }, 'ذخیره'), h('button', { class: 'btn ghost', onclick: close }, 'بستن'))]);
}
function pwDlg(m) {
  const pw = h('input', { type: 'password', dir: 'ltr', autocomplete: 'new-password' });
  modal((close) => [h('h2', {}, 'رمز جدید برای ' + m.name), field('رمز جدید', pw, 'حداقل ۸ نویسه'), h('div', { class: 'acts' }, h('button', { class: 'btn', onclick: async () => { if (await run(() => api.resetPassword(m.id, pw.value), 'رمز عوض شد.')) close(); } }, 'ثبت'), h('button', { class: 'btn ghost', onclick: close }, 'بستن'))]);
}

// ---------- تنظیمات ----------
function settingsView(main) {
  const parts = [];
  if (can('manage_org')) {
    const nm = h('input', { value: S.me.org.name });
    parts.push(h('div', { class: 'panel' }, h('h2', {}, 'سازمان'), h('div', { class: 'hint' }, 'کد سازمان: ' + S.me.org.slug), field('نام سازمان', nm), h('div', { class: 'acts' }, h('button', { class: 'btn', onclick: async () => { if (await run(() => api.updateOrg(nm.value.trim(), S.me.org.settings), 'ذخیره شد.')) { S.me.org.name = nm.value.trim(); renderShell(); } } }, 'ذخیره'))));
  }
  if (can('manage_org')) {
    const hue = h('input', { type: 'range', min: 0, max: 359, value: S.me.org.settings?.accent_h ?? 197, 'aria-label': 'رنگ برند', style: 'min-height:0;padding:0' });
    hue.addEventListener('input', () => document.documentElement.style.setProperty('--bh', hue.value));
    const log = h('div', { class: 'hint' });
    parts.push(h('div', { class: 'panel' }, h('h2', {}, 'ظاهر'), field('رنگ برند سازمان', hue), h('div', { class: 'acts' }, h('button', { class: 'btn', onclick: async () => { const settings = { ...(S.me.org.settings || {}), accent_h: Number(hue.value) }; if (await run(() => api.updateOrg(S.me.org.name, settings), 'ذخیره شد.')) S.me.org.settings = settings; } }, 'ذخیرهٔ رنگ'))),
      h('div', { class: 'panel' }, h('h2', {}, 'پشتیبان‌گیری'), h('div', { class: 'hint', style: 'margin-bottom:8px' }, 'یک فایل JSON از همهٔ داده‌های سازمان (وظایف، تیم، پروژه، فرایند، گزارش تغییرات). پلن رایگان Supabase بکاپ خودکار ندارد؛ این را مرتب بگیر و جای امنی نگه دار. رمزها و خود فایل‌های پیوست در آن نیستند.'),
        h('div', { class: 'acts' }, h('button', { class: 'btn', onclick: async (e) => { e.target.disabled = true; const out = await run(() => api.backupAll((n, c) => { log.textContent = `«${n}» — ${toFa(c)} ردیف`; })); e.target.disabled = false; if (!out) return; const bad = Object.entries(out.tables).filter(([, v]) => v.error).map(([k]) => k);
          const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' })); const a = h('a', { href: url, download: `karrah-backup-${S.me.org.slug}-${todayIso()}.json` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
          log.textContent = bad.length ? 'گرفته شد، ولی این جدول‌ها خطا دادند: ' + bad.join('، ') : 'پشتیبان گرفته شد.'; } }, 'دانلود پشتیبان')), log));
  }
  if (can('manage_org')) {
    const TY = { text: 'متن', number: 'عدد', date: 'تاریخ', select: 'انتخابی' };
    const defs = (S.me.org.settings?.task_fields || []).map((d) => ({ ...d, optText: (d.options || []).join('، ') }));
    const box = h('div'); const draw = () => box.replaceChildren(...defs.map((d, i) => h('div', { class: 'erow' },
      h('input', { type: 'text', value: d.label, placeholder: 'عنوان فیلد', 'aria-label': 'عنوان فیلد', oninput: (e) => (d.label = e.target.value) }),
      h('select', { 'aria-label': 'نوع', disabled: !!d.key, onchange: (e) => { d.type = e.target.value; draw(); } }, Object.entries(TY).map(([k, l]) => h('option', { value: k, selected: d.type === k }, l))),
      d.type === 'select' ? h('input', { type: 'text', value: d.optText, placeholder: 'گزینه‌ها با ویرگول', 'aria-label': 'گزینه‌ها', oninput: (e) => (d.optText = e.target.value) }) : null,
      h('button', { class: 'btn ghost sm', onclick: () => { defs.splice(i, 1); draw(); } }, 'حذف'))));
    draw();
    parts.push(h('div', { class: 'panel' }, h('h2', {}, 'فیلدهای سفارشی وظیفه'), h('div', { class: 'hint', style: 'margin-bottom:8px' }, 'فیلد اضافه می‌کنی، در فرم همهٔ وظایف می‌آید. حذف فیلد، داده‌های قبلی را پاک نمی‌کند.'), box,
      h('div', { class: 'acts' }, h('button', { class: 'btn ghost', onclick: () => { defs.push({ label: '', type: 'text', optText: '' }); draw(); } }, '+ فیلد'),
        h('button', { class: 'btn', onclick: async () => {
          const out = []; for (const d of defs) { if (!d.label.trim()) return toast('عنوان فیلد خالی است.', true); const o = { key: d.key || 'f' + Math.random().toString(36).slice(2, 8), label: d.label.trim(), type: d.type }; if (d.type === 'select') { o.options = d.optText.split(/[,،]/).map((x) => x.trim()).filter(Boolean); if (!o.options.length) return toast('برای فیلد انتخابی گزینه بنویس.', true); } out.push(o); }
          const settings = { ...(S.me.org.settings || {}), task_fields: out };
          if (await run(() => api.updateOrg(S.me.org.name, settings), 'ذخیره شد.')) { S.me.org.settings = settings; renderShell(); } } }, 'ذخیرهٔ فیلدها'))));
  }
  if (can('manage_statuses')) {
    const rows = S.statuses.map((s) => ({ ...s }));
    const box = h('div'); const draw = () => box.replaceChildren(...rows.map((s, i) => h('div', { class: 'erow' },
      h('input', { type: 'text', value: s.name, 'aria-label': 'نام وضعیت', oninput: (e) => (s.name = e.target.value) }), h('input', { type: 'color', value: s.color, 'aria-label': 'رنگ', oninput: (e) => (s.color = e.target.value) }),
      h('select', { 'aria-label': 'دستهٔ وضعیت', onchange: (e) => (s.category = e.target.value) }, Object.entries(CATS).map(([k, l]) => h('option', { value: k, selected: s.category === k }, l))),
      h('button', { class: 'btn ghost sm', onclick: async () => { if (s.id) { if (!confirm('این وضعیت حذف شود؟')) return; if (!await run(() => api.deleteStatus(s.id), 'حذف شد.')) return; await reload('task_statuses'); } rows.splice(i, 1); draw(); } }, 'حذف'))));
    draw();
    parts.push(h('div', { class: 'panel' }, h('h2', {}, 'وضعیت‌های وظیفه'), h('div', { class: 'hint', style: 'margin-bottom:8px' }, 'اسم و رنگ آزاد است؛ «دسته» تعیین می‌کند چه کسی اجازهٔ انتخابش را دارد.'), box,
      h('div', { class: 'acts' }, h('button', { class: 'btn ghost', onclick: () => { rows.push({ name: '', color: '#888888', category: 'active', position: rows.length }); draw(); } }, '+ وضعیت'),
        h('button', { class: 'btn', onclick: async () => { for (let i = 0; i < rows.length; i++) { rows[i].position = i; if (!rows[i].name.trim()) return toast('نام وضعیت خالی است.', true); } if (await run(async () => { for (const r of rows) await api.saveStatus({ ...r, name: r.name.trim() }); }, 'ذخیره شد.')) { await reload('task_statuses'); renderShell(); } } }, 'ذخیرهٔ وضعیت‌ها'))));
  }
  if (can('manage_roles')) {
    const box = h('div');
    for (const r of S.roles) {
      const nm = h('input', { type: 'text', value: r.name, disabled: r.is_system }); const sel = new Set(r.permissions);
      box.append(h('div', { class: 'panel', style: 'background:var(--bg)' }, h('div', { class: 'erow' }, nm, r.is_system ? h('span', { class: 'pill' }, 'پیش‌فرض') : null),
        h('div', { class: 'perms' }, Object.entries(PERMS).map(([k, l]) => h('label', {}, h('input', { type: 'checkbox', checked: sel.has(k), disabled: !can(k) || r.name === 'مالک', onchange: (e) => (e.target.checked ? sel.add(k) : sel.delete(k)) }), l))),
        r.name === 'مالک' ? null : h('div', { class: 'acts', style: 'margin-top:4px' }, h('button', { class: 'btn sm', onclick: async () => { if (await run(() => api.saveRole({ id: r.id, name: nm.value.trim(), permissions: [...sel] }), 'ذخیره شد.')) { await reload('roles'); renderShell(); } } }, 'ذخیره'), r.is_system ? null : h('button', { class: 'btn ghost sm', onclick: async () => { if (confirm('این نقش حذف شود؟') && await run(() => api.deleteRole(r.id), 'حذف شد.')) { await reload(); renderShell(); } } }, 'حذف'))));
    }
    const nn = h('input', { type: 'text', placeholder: 'نام نقش جدید' });
    parts.push(h('div', { class: 'panel' }, h('h2', {}, 'نقش‌ها و دسترسی‌ها'), box, h('div', { class: 'erow' }, nn, h('button', { class: 'btn ghost', onclick: async () => { if (!nn.value.trim()) return; if (await run(() => api.saveRole({ name: nn.value.trim(), permissions: [] }), 'نقش ساخته شد.')) { await reload('roles'); renderShell(); } } }, '+ نقش'))));
  }
  main.replaceChildren(...parts);
}

// ---------- گزارش تغییرات ----------
async function auditView(main) {
  main.replaceChildren(h('div', { class: 'empty' }, 'در حال بارگذاری…'));
  const rows = await api.loadAudit(); const T = { tasks: 'وظیفه', profiles: 'عضو', roles: 'نقش', task_statuses: 'وضعیت' }, O = { INSERT: 'ساخت', UPDATE: 'ویرایش', DELETE: 'حذف' };
  main.replaceChildren(h('h2', { style: 'margin-top:0' }, 'آخرین تغییرات'), rows.length ? h('table', { class: 'list' }, h('thead', {}, h('tr', {}, ['زمان', 'کاربر', 'عملیات', 'مورد'].map((x) => h('th', {}, x)))),
    h('tbody', {}, rows.map((r) => h('tr', {}, h('td', {}, dateTimeFa(r.at)), h('td', {}, nameOf(r.actor_id)), h('td', {}, O[r.op] || r.op), h('td', {}, T[r.table_name] || r.table_name, ' ', (r.new_data?.title || r.new_data?.name || r.old_data?.title || r.old_data?.name || '')))))) : h('div', { class: 'empty' }, 'هنوز موردی ثبت نشده.'));
}

try { await boot(); } catch (e) { $app.replaceChildren(h('div', { class: 'auth' }, h('div', { class: 'auth-box' }, h('h1', {}, 'کارراه'), h('p', { class: 'sub' }, 'اتصال برقرار نشد: ' + e.message + ' — مقادیر js/config.js را بررسی کن.')))); }

// ---------- فرایندها ----------
const stName = (id) => byId(S.wf.stages, id)?.name || '—';
const wfName = (id) => byId(S.wf.workflows, id)?.name || '—';
const ISTAT = { running: 'در جریان', completed: 'تکمیل‌شده', cancelled: 'لغوشده' };
function canAct(i) {
  const s = byId(S.wf.stages, i.current_stage_id), me = S.me.profile; if (!s || i.status !== 'running') return false;
  return s.owner_id === me.id || (s.owner_role_id && s.owner_role_id === me.role_id) || (!s.owner_id && !s.owner_role_id && i.started_by === me.id) || can('manage_workflows');
}
function flowsView(main) {
  const active = S.wf.workflows.filter((w) => w.active);
  const waiting = S.inst.filter(canAct), others = S.inst.filter((i) => !waiting.includes(i));
  const row = (i) => h('tr', { class: 'row', tabIndex: 0, onclick: () => openInstance(i) }, h('td', {}, i.title), h('td', { class: 'hide-s' }, wfName(i.workflow_id)), h('td', {}, h('span', { class: 'pill' }, i.status === 'running' ? stName(i.current_stage_id) : ISTAT[i.status])), h('td', { class: 'hide-s' }, isoToJalali(i.started_at)));
  const tbl = (rows) => h('table', { class: 'list' }, h('thead', {}, h('tr', {}, ['عنوان', 'فرایند', 'وضعیت', 'شروع'].map((x, k) => h('th', { class: k % 3 ? (k === 2 ? '' : 'hide-s') : '' }, x)))), h('tbody', {}, rows.map(row)));
  main.replaceChildren(h('div', {},
    h('div', { class: 'bar' }, h('h2', { style: 'margin:0' }, 'فرایندها'), h('span', { class: 'sp' }),
      active.length ? h('select', { 'aria-label': 'شروع فرایند', onchange: (e) => { const v = e.target.value; e.target.value = ''; if (v) startDlg(byId(S.wf.workflows, v)); } }, h('option', { value: '' }, '+ شروع فرایند…'), active.map((w) => h('option', { value: w.id }, w.name))) : null,
      can('manage_workflows') ? h('button', { class: 'btn ghost', onclick: designerList }, 'طراحی فرایندها') : null),
    h('h3', {}, 'منتظر اقدام تو'), waiting.length ? tbl(waiting) : h('div', { class: 'empty' }, 'موردی منتظر تو نیست.'),
    others.length ? [h('h3', { style: 'margin-top:22px' }, 'سایر موارد'), tbl(others)] : null,
    !active.length && !S.inst.length ? h('div', { class: 'empty' }, can('manage_workflows') ? 'هنوز فرایند فعالی نیست؛ از «طراحی فرایندها» یکی بساز.' : 'هنوز فرایند فعالی تعریف نشده.') : null));
}
function startDlg(w) {
  const t = h('input', { placeholder: 'مثلاً: خرید ورق MDF', maxLength: 200 });
  modal((close) => [h('h2', {}, 'شروع «' + w.name + '»'), field('عنوان این مورد', t), h('div', { class: 'acts' }, h('button', { class: 'btn', onclick: async () => { if (!t.value.trim()) return toast('عنوان لازم است.', true); if (await run(() => api.startWorkflow(w.id, t.value.trim()), 'شروع شد.')) { close(); await reload('workflow_instances'); renderShell(); } } }, 'شروع'), h('button', { class: 'btn ghost', onclick: close }, 'بستن'))]);
}
function openInstance(i) {
  const hist = h('div'); const note = h('input', { placeholder: 'توضیح (اختیاری)', maxLength: 500 });
  const trs = S.wf.transitions.filter((t) => t.from_stage_id === i.current_stage_id);
  const after = async () => { await reload('workflow_instances'); renderShell(); };
  modal((close) => {
    api.loadHistory(i.id).then((hs) => hist.replaceChildren(...hs.map((x) => h('div', { class: 'cm' }, h('div', { class: 'by' }, nameOf(x.actor_id) + ' · ' + dateTimeFa(x.at)), (x.from_stage_id ? stName(x.from_stage_id) + ' ← ' : '') + stName(x.to_stage_id) + (x.note ? ' — ' + x.note : '')))));
    return [h('h2', {}, i.title), h('div', { class: 'hint' }, wfName(i.workflow_id) + ' · ' + (i.status === 'running' ? 'مرحلهٔ فعلی: ' + stName(i.current_stage_id) : ISTAT[i.status])),
      canAct(i) ? [h('div', { style: 'margin-top:12px' }, field('توضیح', note)), h('div', { class: 'acts' }, trs.map((t) => h('button', { class: 'btn', onclick: async () => { if (await run(() => api.advance(i.id, t.id, note.value), 'انجام شد.')) { close(); await after(); } } }, t.label + ' ← ' + stName(t.to_stage_id))))]
        : (i.status === 'running' ? h('div', { class: 'hint', style: 'margin-top:10px' }, 'نوبت کس دیگری است.') : null),
      h('h2', { style: 'margin-top:18px;font-size:1.05rem' }, 'تاریخچه'), hist,
      h('div', { class: 'acts' }, h('button', { class: 'btn ghost', onclick: close }, 'بستن'), h('span', { class: 'sp' }),
        (i.status === 'running' && (i.started_by === S.me.profile.id || can('manage_workflows'))) ? h('button', { class: 'btn danger sm', onclick: async () => { if (confirm('این مورد لغو شود؟') && await run(() => api.cancelInstance(i.id, note.value), 'لغو شد.')) { close(); await after(); } } }, 'لغو') : null)];
  });
}
function designerList() {
  modal((close) => {
    const box = h('div'); const draw = () => box.replaceChildren(...(S.wf.workflows.length ? S.wf.workflows.map((w) => h('div', { class: 'node' }, h('span', { class: 'nm' }, w.name), h('span', { class: 'pill' }, w.active ? 'فعال' : 'غیرفعال'), h('span', { class: 'sp' }), h('button', { class: 'btn ghost sm', onclick: () => { close(); designer(w.id); } }, 'ویرایش'))) : [h('div', { class: 'empty' }, 'فرایندی نیست.')]));
    draw(); const nm = h('input', { placeholder: 'نام فرایند جدید', maxLength: 60 });
    return [h('h2', {}, 'طراحی فرایندها'), box, h('div', { class: 'erow', style: 'margin-top:10px' }, nm, h('button', { class: 'btn', onclick: async () => { if (!nm.value.trim()) return; if (await run(() => api.saveWorkflow({ name: nm.value.trim() }), 'ساخته شد.')) { await reload('workflows'); const w = S.wf.workflows.find((x) => x.name === nm.value.trim()); close(); if (w) designer(w.id); } } }, '+ ساخت')), h('div', { class: 'acts' }, h('button', { class: 'btn ghost', onclick: () => { close(); renderShell(); } }, 'بستن'))];
  });
}
function designer(wid) {
  modal((close) => {
    const body = h('div');
    const redraw = async () => {
      await reload('workflows'); const w = byId(S.wf.workflows, wid); if (!w) { close(); return renderShell(); }
      const stages = S.wf.stages.filter((s) => s.workflow_id === wid), trans = S.wf.transitions.filter((t) => t.workflow_id === wid);
      const probs = await api.workflowProblems(wid).catch(() => []); const locked = w.active;
      const stRows = stages.map((s) => { const own = h('select', { disabled: locked, 'aria-label': 'مسئول مرحله', onchange: async (e) => { const v = e.target.value; const p = { ...s, owner_id: v.startsWith('u:') ? v.slice(2) : null, owner_role_id: v.startsWith('r:') ? v.slice(2) : null }; if (await run(() => api.saveStage(p))) redraw(); } },
          h('option', { value: '' }, 'شروع‌کنندهٔ فرایند'), h('optgroup', { label: 'نقش' }, S.roles.map((r) => h('option', { value: 'r:' + r.id, selected: s.owner_role_id === r.id }, r.name))), h('optgroup', { label: 'فرد' }, S.team.filter((m) => m.active).map((m) => h('option', { value: 'u:' + m.id, selected: s.owner_id === m.id }, m.name))));
        const kind = h('select', { disabled: locked, 'aria-label': 'نوع مرحله', onchange: async (e) => { if (await run(() => api.saveStage({ ...s, is_start: e.target.value === 's', is_end: e.target.value === 'e' }))) redraw(); } }, [['', 'میانی'], ['s', 'شروع'], ['e', 'پایان']].map(([v, l]) => h('option', { value: v, selected: (s.is_start ? 's' : s.is_end ? 'e' : '') === v }, l)));
        return h('div', { class: 'erow' }, h('strong', { style: 'flex:1.5;min-width:110px' }, s.name), kind, own, locked ? null : h('button', { class: 'btn ghost sm', onclick: async () => { if (confirm('مرحله حذف شود؟') && await run(() => api.deleteStage(s.id))) redraw(); } }, 'حذف')); });
      const nS = h('input', { type: 'text', placeholder: 'نام مرحلهٔ جدید' });
      const fromS = h('select', { 'aria-label': 'از' }, stages.filter((s) => !s.is_end).map((s) => h('option', { value: s.id }, s.name)));
      const toS = h('select', { 'aria-label': 'به' }, stages.map((s) => h('option', { value: s.id }, s.name)));
      const lab = h('input', { type: 'text', placeholder: 'برچسب (مثلاً تأیید)' });
      body.replaceChildren(
        h('div', { class: 'hint' }, locked ? 'این فرایند فعال است؛ برای ویرایش ساختار اول غیرفعالش کن.' : 'مرحله‌ها و مسیرها را بساز، بعد فعال کن.'),
        h('h3', {}, 'مرحله‌ها'), ...stRows, locked ? null : h('div', { class: 'erow' }, nS, h('button', { class: 'btn ghost sm', onclick: async () => { if (!nS.value.trim()) return; if (await run(() => api.saveStage({ workflow_id: wid, name: nS.value.trim(), position: stages.length, is_start: !stages.length }))) redraw(); } }, '+ مرحله')),
        h('h3', {}, 'مسیرها'), ...trans.map((t) => h('div', { class: 'erow' }, h('span', { style: 'flex:1' }, stName(t.from_stage_id) + '  ←  ' + stName(t.to_stage_id) + '   (' + t.label + ')'), locked ? null : h('button', { class: 'btn ghost sm', onclick: async () => { if (await run(() => api.deleteTransition(t.id))) redraw(); } }, 'حذف'))),
        locked || stages.length < 2 ? null : h('div', { class: 'erow' }, fromS, toS, lab, h('button', { class: 'btn ghost sm', onclick: async () => { if (!lab.value.trim()) return toast('برچسب لازم است.', true); if (await run(() => api.saveTransition({ workflow_id: wid, from_stage_id: fromS.value, to_stage_id: toS.value, label: lab.value.trim() }))) redraw(); } }, '+ مسیر')),
        !locked && probs.length ? h('div', { class: 'hint bad' }, probs.map((p) => h('div', {}, '• ' + p))) : null,
        h('div', { class: 'acts' }, h('button', { class: 'btn', onclick: async () => { if (await run(() => api.setWorkflowActive(wid, !w.active), w.active ? 'غیرفعال شد.' : 'فعال شد.')) redraw(); } }, w.active ? 'غیرفعال کردن' : 'فعال کردن'),
          h('button', { class: 'btn ghost', onclick: () => { close(); renderShell(); } }, 'بستن'), h('span', { class: 'sp' }),
          locked ? null : h('button', { class: 'btn danger sm', onclick: async () => { if (confirm('کل فرایند حذف شود؟') && await run(() => api.deleteWorkflow(wid), 'حذف شد.')) { close(); await reload('workflows'); renderShell(); } } }, 'حذف')));
      h2.textContent = 'طراحی: ' + w.name;
    };
    const h2 = h('h2', {}, 'طراحی'); redraw(); return [h2, body];
  });
}

// ---------- پروژه‌ها ----------
function projectsView(main) {
  const prog = (p) => { const ts = S.tasks.filter((t) => t.project_id === p.id); const done = ts.filter((t) => stOf(t.status_id)?.category === 'done').length; return { n: ts.length, done, pct: ts.length ? Math.round((done / ts.length) * 100) : 0 }; };
  const cards = S.projects.map((p) => { const g = prog(p); return h('div', { class: 'panel' }, h('div', { class: 'erow' }, h('h2', { style: 'margin:0;flex:1' }, p.name), p.status === 'archived' ? h('span', { class: 'pill' }, 'بایگانی') : null, p.lead_id ? h('span', { class: 'hint' }, 'سرپرست: ' + nameOf(p.lead_id)) : null),
    p.description ? h('div', { class: 'hint' }, p.description) : null,
    h('div', { style: 'height:8px;background:var(--line);border-radius:99px;margin:10px 0 4px;overflow:hidden', role: 'progressbar', 'aria-valuenow': g.pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('div', { style: `height:100%;width:${g.pct}%;background:var(--ok)` })),
    h('div', { class: 'hint' }, `${toFa(g.done)} از ${toFa(g.n)} وظیفه تأییدشده (${toFa(g.pct)}٪)`),
    h('div', { class: 'acts' }, h('button', { class: 'btn ghost sm', onclick: () => { S.projFilter = p.id; S.tab = 'tasks'; renderShell(); } }, 'دیدن وظایف'), can('assign_tasks') ? [h('button', { class: 'btn ghost sm', onclick: () => projDlg(p) }, 'ویرایش')] : null)); });
  main.replaceChildren(h('div', {}, h('div', { class: 'bar' }, h('h2', { style: 'margin:0' }, 'پروژه‌ها'), h('span', { class: 'sp' }), can('assign_tasks') ? h('button', { class: 'btn', onclick: () => projDlg(null) }, '+ پروژهٔ جدید') : null), cards.length ? cards : h('div', { class: 'empty' }, 'هنوز پروژه‌ای نیست.')));
}
function projDlg(p) {
  const name = h('input', { value: p?.name || '', maxLength: 80 }), desc = h('textarea', { value: p?.description || '' });
  const lead = h('select', {}, h('option', { value: '' }, '— بدون سرپرست —'), S.team.filter((m) => m.active).map((m) => h('option', { value: m.id, selected: p?.lead_id === m.id }, m.name)));
  const arch = h('input', { type: 'checkbox', checked: p?.status === 'archived', style: 'width:auto;min-height:0' });
  modal((close) => [h('h2', {}, p ? 'ویرایش پروژه' : 'پروژهٔ جدید'), field('نام', name), field('توضیح', desc), field('سرپرست', lead),
    p ? h('label', { style: 'display:flex;gap:8px;align-items:center;color:var(--ink)' }, arch, 'بایگانی') : null,
    h('div', { class: 'acts' }, h('button', { class: 'btn', onclick: async () => { if (!name.value.trim()) return toast('نام لازم است.', true); if (await run(() => api.saveProject({ id: p?.id, name: name.value.trim(), description: desc.value, lead_id: lead.value, status: arch.checked ? 'archived' : 'active' }), 'ذخیره شد.')) { close(); await reload('projects'); renderShell(); } } }, 'ذخیره'), h('button', { class: 'btn ghost', onclick: close }, 'بستن'), h('span', { class: 'sp' }),
      p ? h('button', { class: 'btn danger sm', onclick: async () => { if (confirm('پروژه حذف شود؟ وظایفش می‌مانند و فقط از پروژه جدا می‌شوند.') && await run(() => api.deleteProject(p.id), 'حذف شد.')) { close(); await reload(); renderShell(); } } }, 'حذف') : null)]);
}

// ---------- آمار ----------
function statsFor(uid) {
  const all = S.tasks.filter((t) => t.assignee_id === uid), cat = (t) => stOf(t.status_id)?.category, done = all.filter((t) => cat(t) === 'done');
  const wd = done.filter((t) => t.due_date && t.completed_at), onTime = wd.filter((t) => t.completed_at.slice(0, 10) <= t.due_date).length;
  const durs = done.filter((t) => t.completed_at).map((t) => new Date(t.completed_at) - new Date(t.created_at));
  return { total: all.length, done: done.length, review: all.filter((t) => cat(t) === 'review').length, open: all.filter((t) => ['todo', 'active', 'rejected'].includes(cat(t))).length, overdue: all.filter(isLate).length,
    onTime: wd.length ? Math.round((onTime * 100) / wd.length) : null, avgDays: durs.length ? durs.reduce((a, b) => a + b, 0) / durs.length / 86400000 : null };
}
function statsView(main) {
  const ids = [...new Set(S.tasks.map((t) => t.assignee_id))]; if (!ids.includes(S.me.profile.id)) ids.unshift(S.me.profile.id);
  const box = (l, v, bad) => h('div', { style: 'background:var(--bg);border-radius:10px;padding:8px 12px;text-align:center;min-width:96px' }, h('div', { style: `font-size:1.4rem;font-weight:700;${bad ? 'color:var(--bad)' : ''}` }, v), h('div', { class: 'hint' }, l));
  const tot = ids.reduce((a, id) => { const s = statsFor(id); for (const k of ['total', 'done', 'review', 'open', 'overdue']) a[k] += s[k]; return a; }, { total: 0, done: 0, review: 0, open: 0, overdue: 0 });
  const card = (title, s, big) => h('div', { class: 'panel' }, h('h2', {}, title), s.total ? h('div', { style: 'height:8px;background:var(--line);border-radius:99px;overflow:hidden;margin-bottom:10px' }, h('div', { style: `height:100%;width:${Math.round((s.done / s.total) * 100)}%;background:var(--ok)` })) : h('div', { class: 'hint' }, 'وظیفه‌ای ثبت نشده.'),
    h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px' }, box('کل', toFa(s.total)), box('تأییدشده', toFa(s.done)), box('در انتظار بررسی', toFa(s.review)), box('باز', toFa(s.open ?? 0)), box('دیرکرد', toFa(s.overdue), s.overdue > 0), s.onTime != null ? box('به‌موقع', toFa(s.onTime) + '٪') : null, s.avgDays != null ? box('میانگین انجام (روز)', toFa(s.avgDays.toFixed(1))) : null));
  main.replaceChildren(h('div', {}, ids.length > 1 ? card('خلاصهٔ آنچه می‌بینی', { ...tot, onTime: null, avgDays: null }) : null, ids.map((id) => card(nameOf(id) + (id === S.me.profile.id ? ' (من)' : ''), statsFor(id)))));
}

// ---------- انبار ----------
const norm = (t) => String(t || '').toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim();
const CSV_HEAD = ['کد', 'نام', 'دسته', 'واحد', 'تعداد', 'محل', 'توضیح'];
function csvParse(text) {
  const rows = []; let row = [], cell = '', q = false; text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ',' || c === '؛' || c === ';' || c === '\t') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x.trim() !== '')) rows.push(row); row = []; } else cell += c; }
  row.push(cell); if (row.some((x) => x.trim() !== '')) rows.push(row); return rows;
}
const csvCell = (v) => { v = String(v ?? ''); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
function download(name, text, type) { const url = URL.createObjectURL(new Blob(['\uFEFF' + text], { type })); const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
const fmtQty = (n) => toFa(Number(n).toLocaleString('en', { maximumFractionDigits: 3 }));
function inventoryView(main) {
  const edit = can('manage_inventory'), cats = [...new Set(S.inv.map((i) => i.category).filter(Boolean))];
  let list = S.inv; if (S.invCat) list = list.filter((i) => i.category === S.invCat); if (S.invQ) list = list.filter((i) => norm(i.name + ' ' + i.code + ' ' + i.location).includes(norm(S.invQ)));
  const q = h('input', { type: 'search', placeholder: 'جست‌وجو در نام، کد یا محل…', value: S.invQ, 'aria-label': 'جست‌وجو', style: 'flex:1;min-width:160px', oninput: (e) => { S.invQ = e.target.value; const pos = e.target.selectionStart; renderShell(); const n = document.querySelector('input[type=search]'); n?.focus(); n?.setSelectionRange(pos, pos); } });
  const file = h('input', { type: 'file', accept: '.csv,text/csv', class: 'hidden', onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importCsv(await f.text()); } });
  const bar = h('div', { class: 'bar' }, q, cats.length ? h('select', { 'aria-label': 'دسته', onchange: (e) => { S.invCat = e.target.value; renderShell(); } }, h('option', { value: '' }, 'همهٔ دسته‌ها'), cats.map((c) => h('option', { value: c, selected: S.invCat === c }, c))) : null,
    h('button', { class: 'btn ghost', onclick: () => download(`karrah-inventory-${todayIso()}.csv`, [CSV_HEAD, ...S.inv.map((i) => [i.code, i.name, i.category, i.unit, i.qty, i.location, i.note])].map((r) => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8') }, 'خروجی CSV'),
    edit ? [file, h('button', { class: 'btn ghost', onclick: () => file.click() }, 'ورود از CSV'), h('button', { class: 'btn', onclick: () => itemDlg(null) }, '+ قلم جدید')] : null);
  const body = !S.inv.length ? h('div', { class: 'empty' }, 'انبار خالی است.' + (edit ? ' قلم اضافه کن یا یک فایل CSV وارد کن (ستون‌ها: ' + CSV_HEAD.join('، ') + ').' : ''))
    : !list.length ? h('div', { class: 'empty' }, 'موردی پیدا نشد.')
    : h('table', { class: 'list' }, h('thead', {}, h('tr', {}, ['نام', 'تعداد', 'واحد', 'محل', 'دسته'].map((x, k) => h('th', { class: k > 2 ? 'hide-s' : '' }, x)))),
      h('tbody', {}, list.map((i) => h('tr', { class: 'row', tabIndex: 0, onclick: () => itemDlg(i), onkeydown: (e) => e.key === 'Enter' && itemDlg(i) }, h('td', {}, i.name, i.code ? h('span', { class: 'hint' }, ' · ' + i.code) : null), h('td', { style: 'font-weight:700' }, fmtQty(i.qty)), h('td', {}, i.unit), h('td', { class: 'hide-s' }, i.location), h('td', { class: 'hide-s' }, i.category)))));
  main.replaceChildren(h('div', {}, bar, body));
}
function itemDlg(it) {
  const edit = can('manage_inventory'), isNew = !it;
  const f = (k, o = {}) => h('input', { value: it?.[k] ?? '', disabled: !edit, ...o });
  const name = f('name', { maxLength: 120 }), code = f('code', { dir: 'ltr', maxLength: 40 }), cat = f('category', { maxLength: 40, list: 'cats' }), unit = f('unit', { maxLength: 20 }), loc = f('location', { maxLength: 60 }), note = f('note', { maxLength: 300 });
  const qty = h('input', { type: 'number', min: 0, step: 'any', dir: 'ltr', value: it?.qty ?? 0, disabled: !edit });
  const hist = h('div');
  modal((close) => {
    if (!isNew) api.loadMoves(it.id).then((ms) => hist.replaceChildren(...(ms.length ? ms.map((m) => h('div', { class: 'cm' }, h('div', { class: 'by' }, nameOf(m.actor_id) + ' · ' + dateTimeFa(m.at)), (m.delta > 0 ? '+' : '') + fmtQty(m.delta) + ' ← ' + fmtQty(m.qty_after))) : [h('div', { class: 'hint' }, 'حرکتی ثبت نشده.')])));
    return [h('h2', {}, isNew ? 'قلم جدید' : it.name), field('نام', name), h('div', { class: 'row2' }, field('تعداد', qty), field('واحد', unit)), h('div', { class: 'row2' }, field('کد', code), field('محل', loc)), field('دسته', cat), h('datalist', { id: 'cats' }, [...new Set(S.inv.map((i) => i.category).filter(Boolean))].map((c) => h('option', { value: c }))), field('توضیح', note),
      edit && !isNew ? h('div', { class: 'erow' }, [-10, -1, 1, 10].map((d) => h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { qty.value = Math.max(0, Number(qty.value || 0) + d); } }, (d > 0 ? '+' : '') + toFa(d)))) : null,
      h('div', { class: 'acts' }, edit ? h('button', { class: 'btn', onclick: async () => { if (!name.value.trim()) return toast('نام لازم است.', true); const n = Number(toEn(qty.value)); if (!(n >= 0)) return toast('تعداد معتبر نیست.', true);
        if (await run(() => api.saveItem({ id: it?.id, name: name.value.trim(), code: code.value.trim(), category: cat.value.trim(), unit: unit.value.trim(), qty: n, location: loc.value.trim(), note: note.value.trim() }), 'ذخیره شد.')) { close(); await reload('inventory_items'); renderShell(); } } }, 'ذخیره') : null,
        h('button', { class: 'btn ghost', onclick: close }, 'بستن'), h('span', { class: 'sp' }),
        edit && !isNew ? h('button', { class: 'btn danger sm', onclick: async () => { if (confirm('این قلم حذف شود؟') && await run(() => api.deleteItem(it.id), 'حذف شد.')) { close(); await reload('inventory_items'); renderShell(); } } }, 'حذف') : null),
      isNew ? null : [h('h2', { style: 'margin-top:18px;font-size:1.05rem' }, 'حرکت‌های اخیر'), hist]];
  });
}
async function importCsv(text) {
  const rows = csvParse(text); if (rows.length < 2) return toast('فایل خالی است.', true);
  const head = rows[0].map((x) => x.trim()); const idx = (n) => head.indexOf(n); if (idx('نام') < 0) return toast('ستون «نام» در فایل نیست. سرستون‌ها: ' + CSV_HEAD.join('، '), true);
  const get = (r, n) => (idx(n) >= 0 ? (r[idx(n)] ?? '').trim() : '');
  const byCode = new Map(S.inv.filter((i) => i.code).map((i) => [norm(i.code), i])), byName = new Map(S.inv.map((i) => [norm(i.name), i]));
  let add = 0, upd = 0, bad = 0;
  const ok = await run(async () => { for (const r of rows.slice(1)) {
    const name = get(r, 'نام'); const qn = toEn(get(r, 'تعداد')).replace(/[,٬\s]/g, ''); const q = qn === '' ? 0 : Number(qn); if (!name || !(q >= 0)) { bad++; continue; }
    const ex = (get(r, 'کد') && byCode.get(norm(get(r, 'کد')))) || byName.get(norm(name));
    const row = { id: ex?.id, name, code: get(r, 'کد') || ex?.code || '', category: get(r, 'دسته') || ex?.category || '', unit: get(r, 'واحد') || ex?.unit || '', qty: q, location: get(r, 'محل') || ex?.location || '', note: get(r, 'توضیح') || ex?.note || '' };
    await api.saveItem(row); ex ? upd++ : add++; } });
  await reload('inventory_items'); renderShell(); if (ok) toast(`ورود تمام شد: ${toFa(add)} جدید، ${toFa(upd)} به‌روزشده` + (bad ? `، ${toFa(bad)} ردیف نامعتبر` : '') + '.');
}
