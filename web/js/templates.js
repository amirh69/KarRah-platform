// قالب‌های نوع فعالیت (طبق سند چشم‌انداز: الگوهای اولیه، نه محدودکننده).
// فقط از همان API معمولی استفاده می‌کند؛ پس همهٔ قفل‌های دیتابیس سر جایشان می‌مانند.
// مالک سازمان همهٔ اجازه‌ها را دارد، پس چیدن قالب بعد از ساخت سازمان بی‌مشکل است.

const P = { team: 'manage_team', assign: 'assign_tasks', approve: 'approve_tasks', rep: 'view_reports', inv: 'view_inventory', minv: 'manage_inventory', wf: 'manage_workflows' };

// سربرگ‌هایی که مالک (یا صاحب اختیار) می‌تواند روشن/خاموش کند؛ وظایف، تیم، آمار و تنظیمات همیشه هستند
export const OPTIONAL_TABS = [['projects', 'پروژه‌ها'], ['inventory', 'انبار'], ['docs', 'اسناد پروژه'], ['requests', 'درخواست‌ها'], ['flows', 'فرایندها']];

export const TEMPLATES = {
  production: {
    label: 'تولیدی و صنعتی', proj: ['سفارش', 'سفارش‌ها'], hint: 'کارخانه، کارگاه، کابینت‌سازی، مونتاژ',
    tabs: ['inventory', 'docs', 'requests', 'flows'],
    pfields: [{ label: 'شمارهٔ سفارش', type: 'text' }, { label: 'نام مشتری', type: 'text' }, { label: 'تعداد کل', type: 'number' }, { label: 'تاریخ تحویل به مشتری', type: 'date' }, { label: 'مواد اصلی', type: 'text' }],
    statuses: [['در صف تولید', '#8a8f98', 'todo'], ['در حال ساخت', '#2f6fdb', 'active'], ['منتظر مواد', '#b36b00', 'active'], ['کنترل کیفیت', '#d98e04', 'review']],
    roles: [['سرپرست تولید', [P.assign, P.approve, P.inv, P.rep]], ['انباردار', [P.inv, P.minv]], ['کنترل کیفیت', [P.approve]]],
    fields: [{ label: 'شمارهٔ سفارش', type: 'text' }, { label: 'تعداد', type: 'number' }, { label: 'خط تولید', type: 'select', options: ['برش', 'مونتاژ', 'رنگ', 'بسته‌بندی'] }],
    flow: { name: 'درخواست مواد اولیه', stages: [['ثبت درخواست', 's'], ['تأیید سرپرست تولید', '', 'سرپرست تولید'], ['تحویل از انبار', '', 'انباردار'], ['تکمیل شد', 'e']], tr: [[0, 1, 'ارسال'], [1, 2, 'تأیید'], [2, 3, 'تحویل شد']] },
  },
  service: {
    label: 'خدماتی', proj: ['پرونده', 'پرونده‌ها'], hint: 'تعمیرات، پشتیبانی، خدمات پس از فروش',
    tabs: ['inventory', 'requests', 'flows'],
    pfields: [{ label: 'نام مشتری', type: 'text' }, { label: 'تلفن مشتری', type: 'text' }, { label: 'نوع خدمت', type: 'select', options: ['تعمیر', 'نصب', 'پشتیبانی', 'بازدید'] }, { label: 'وضعیت ضمانت', type: 'select', options: ['دارد', 'ندارد'] }, { label: 'هزینهٔ برآوردی (تومان)', type: 'number' }],
    statuses: [['در حال رسیدگی', '#2f6fdb', 'active'], ['منتظر مشتری', '#b36b00', 'active'], ['منتظر قطعه', '#8e5bd1', 'active']],
    roles: [['سرپرست خدمات', [P.assign, P.approve, P.rep, P.team]], ['تکنسین', []], ['پشتیبان', [P.assign]]],
    fields: [{ label: 'نام مشتری', type: 'text' }, { label: 'تلفن مشتری', type: 'text' }, { label: 'اولویت', type: 'select', options: ['فوری', 'عادی', 'کم'] }],
    flow: { name: 'درخواست خدمت', stages: [['ثبت درخواست', 's'], ['ارجاع به تکنسین', '', 'سرپرست خدمات'], ['انجام کار', '', 'تکنسین'], ['بسته شد', 'e']], tr: [[0, 1, 'ثبت'], [1, 2, 'ارجاع'], [2, 3, 'انجام شد']] },
  },
  project: {
    label: 'پروژه‌ای و پیمانکاری', proj: ['پروژه', 'پروژه‌ها'], hint: 'ساختمان، دکوراسیون، تأسیسات، عمرانی',
    tabs: ['inventory', 'docs', 'requests', 'flows'],
    pfields: [{ label: 'کارفرما', type: 'text' }, { label: 'محل پروژه', type: 'text' }, { label: 'فاز', type: 'select', options: ['طراحی', 'اجرا', 'تحویل'] }, { label: 'برآورد هزینه (تومان)', type: 'number' }, { label: 'تاریخ تحویل نهایی', type: 'date' }],
    statuses: [['در حال اجرا', '#2f6fdb', 'active'], ['منتظر مجوز', '#b36b00', 'active'], ['بازبینی کارفرما', '#d98e04', 'review']],
    roles: [['مدیر پروژه', [P.assign, P.approve, P.rep, P.team]], ['سرپرست کارگاه', [P.assign]], ['کنترل پروژه', [P.rep]]],
    fields: [{ label: 'فاز', type: 'select', options: ['طراحی', 'اجرا', 'تحویل'] }, { label: 'محل پروژه', type: 'text' }, { label: 'برآورد هزینه (تومان)', type: 'number' }],
    flow: { name: 'تغییر دستور کار', stages: [['ثبت تغییر', 's'], ['بررسی مدیر پروژه', '', 'مدیر پروژه'], ['ابلاغ به کارگاه', '', 'سرپرست کارگاه'], ['ابلاغ شد', 'e']], tr: [[0, 1, 'ارسال'], [1, 2, 'تأیید'], [2, 3, 'ابلاغ شد']] },
  },
  trade: {
    label: 'بازرگانی و فروش', proj: ['سفارش', 'سفارش‌ها'], hint: 'فروشگاه، پخش، واردات و صادرات',
    tabs: ['inventory', 'requests'],
    pfields: [{ label: 'نوع معامله', type: 'select', options: ['فروش', 'خرید'] }, { label: 'طرف حساب', type: 'text' }, { label: 'مبلغ (تومان)', type: 'number' }, { label: 'شمارهٔ فاکتور', type: 'text' }, { label: 'شرایط پرداخت', type: 'select', options: ['نقد', 'چک', 'اعتباری'] }, { label: 'سررسید پرداخت', type: 'date' }],
    statuses: [['در حال پیگیری', '#2f6fdb', 'active'], ['منتظر پرداخت', '#b36b00', 'active']],
    roles: [['مدیر فروش', [P.assign, P.approve, P.rep, P.inv]], ['فروشنده', []], ['مسئول خرید', [P.assign, P.inv]], ['انباردار', [P.inv, P.minv]]],
    fields: [{ label: 'نام مشتری یا تأمین‌کننده', type: 'text' }, { label: 'مبلغ (تومان)', type: 'number' }, { label: 'شمارهٔ فاکتور', type: 'text' }],
    flow: { name: 'پیش‌فاکتور', stages: [['ثبت پیش‌فاکتور', 's'], ['تأیید مدیر فروش', '', 'مدیر فروش'], ['صدور فاکتور', '', 'مسئول خرید'], ['تکمیل شد', 'e']], tr: [[0, 1, 'ارسال'], [1, 2, 'تأیید'], [2, 3, 'فاکتور صادر شد']] },
  },
  office: {
    label: 'اداری و سازمانی', proj: ['پرونده', 'پرونده‌ها'], hint: 'شرکت، مؤسسه، دفتر اداری',
    tabs: ['docs', 'requests', 'flows'],
    pfields: [{ label: 'شمارهٔ نامه یا پرونده', type: 'text' }, { label: 'فرستنده یا گیرنده', type: 'text' }, { label: 'نوع', type: 'select', options: ['درخواست', 'نامه', 'قرارداد', 'گزارش'] }, { label: 'محرمانگی', type: 'select', options: ['عادی', 'محرمانه'] }],
    statuses: [['نیاز به امضا', '#d98e04', 'review'], ['در حال پیگیری', '#2f6fdb', 'active']],
    roles: [['مدیر اداری', [P.team, P.assign, P.approve, P.rep]], ['کارمند', []], ['بایگانی', []]],
    fields: [{ label: 'شمارهٔ نامه', type: 'text' }, { label: 'واحد', type: 'text' }, { label: 'نوع مدرک', type: 'select', options: ['نامه', 'قرارداد', 'گزارش', 'فرم'] }],
    flow: { name: 'درخواست اداری', stages: [['ثبت درخواست', 's'], ['تأیید مدیر اداری', '', 'مدیر اداری'], ['ثبت نهایی', '', 'بایگانی'], ['بایگانی شد', 'e']], tr: [[0, 1, 'ارسال'], [1, 2, 'تأیید'], [2, 3, 'ثبت شد']] },
  },
  logistics: {
    label: 'لجستیک و حمل‌ونقل', proj: ['محموله', 'محموله‌ها'], hint: 'انبارداری، توزیع، حمل‌ونقل',
    tabs: ['inventory', 'docs', 'requests'],
    pfields: [{ label: 'شمارهٔ بارنامه', type: 'text' }, { label: 'نوع بار', type: 'text' }, { label: 'مبدأ', type: 'text' }, { label: 'مقصد', type: 'text' }, { label: 'مسافت (کیلومتر)', type: 'number' }, { label: 'وزن (کیلوگرم)', type: 'number' }, { label: 'هزینهٔ حمل (تومان)', type: 'number' }, { label: 'خودرو و راننده', type: 'text' }],
    statuses: [['بارگیری', '#2f6fdb', 'active'], ['در مسیر', '#1b8aa6', 'active'], ['مشکل در تحویل', '#b36b00', 'active']],
    roles: [['مسئول توزیع', [P.assign, P.approve, P.rep, P.inv]], ['راننده', []], ['انباردار', [P.inv, P.minv]]],
    fields: [{ label: 'مبدأ', type: 'text' }, { label: 'مقصد', type: 'text' }, { label: 'شمارهٔ بارنامه', type: 'text' }, { label: 'وزن (کیلوگرم)', type: 'number' }],
    flow: { name: 'درخواست حمل', stages: [['ثبت درخواست', 's'], ['تخصیص خودرو', '', 'مسئول توزیع'], ['تحویل در مقصد', '', 'راننده'], ['تحویل شد', 'e']], tr: [[0, 1, 'ثبت'], [1, 2, 'تخصیص'], [2, 3, 'تحویل شد']] },
  },
  education: {
    label: 'آموزشی و پژوهشی', proj: ['دوره', 'دوره‌ها'], hint: 'آموزشگاه، مرکز آموزشی، پژوهشی',
    tabs: ['docs', 'requests'],
    pfields: [{ label: 'مدرس', type: 'text' }, { label: 'تعداد جلسات برنامه‌ریزی‌شده', type: 'number' }, { label: 'ساعت کل دوره', type: 'number' }, { label: 'تعداد هنرجو', type: 'number' }, { label: 'سطح', type: 'select', options: ['مقدماتی', 'متوسط', 'پیشرفته'] }, { label: 'تاریخ شروع', type: 'date' }],
    statuses: [['در حال برگزاری', '#2f6fdb', 'active'], ['بررسی مدرس', '#d98e04', 'review']],
    roles: [['مسئول آموزش', [P.team, P.assign, P.approve, P.rep]], ['مدرس', [P.assign]], ['هنرجو', []]],
    fields: [{ label: 'نام دوره', type: 'text' }, { label: 'ترم', type: 'text' }, { label: 'نمره', type: 'number' }],
    flow: { name: 'ثبت‌نام دوره', stages: [['درخواست ثبت‌نام', 's'], ['تأیید مسئول آموزش', '', 'مسئول آموزش'], ['تخصیص به کلاس', '', 'مدرس'], ['ثبت‌نام کامل شد', 'e']], tr: [[0, 1, 'ارسال'], [1, 2, 'تأیید'], [2, 3, 'تخصیص یافت']] },
  },
};

const RANK = { todo: 0, active: 1, review: 2, done: 3, rejected: 4 };

// چند نوع هم‌زمان هم می‌شود؛ موارد تکراری (هم‌نام) یک‌بار ساخته می‌شوند.
export async function applyTemplates(api, keys) {
  const T = keys.map((k) => TEMPLATES[k]).filter(Boolean); if (!T.length) return { ok: 0, skipped: [] };
  const skipped = [];
  const step = async (name, fn) => { try { await fn(); } catch (e) { skipped.push(name + ': ' + e.message); } };

  await step('وضعیت‌ها', async () => {
    const have = new Set((await api.loadStatuses()).map((s) => s.name));
    for (const t of T) for (const [name, color, category] of t.statuses) if (!have.has(name)) { have.add(name); await api.saveStatus({ name, color, category, position: 99 }); }
    const all = await api.loadStatuses();
    const sorted = [...all].sort((a, b) => RANK[a.category] - RANK[b.category] || a.position - b.position);
    for (const [i, s] of sorted.entries()) if (s.position !== i) await api.saveStatus({ ...s, position: i });
  });

  await step('نقش‌ها', async () => {
    const want = new Map();
    for (const t of T) for (const [name, perms] of t.roles) want.set(name, [...new Set([...(want.get(name) || []), ...perms])]);
    const have = new Set((await api.loadRoles()).map((r) => r.name));
    for (const [name, permissions] of want) if (!have.has(name)) await api.saveRole({ name, permissions });
  });

  await step('فیلدها', async () => {
    const me = await api.me(); const old = me.org.settings?.task_fields || []; const labels = new Set(old.map((f) => f.label)); const out = [...old];
    for (const t of T) for (const f of t.fields) if (!labels.has(f.label)) { labels.add(f.label); out.push({ key: 'f' + Math.random().toString(36).slice(2, 8), ...f }); }
    await api.updateOrg(me.org.name, { ...(me.org.settings || {}), task_fields: out });
  });

  // مشخصات پروژه، فهرست نوع‌های فعالیت، اسم «پروژه» و سربرگ‌ها
  await step('نوع فعالیت و سربرگ‌ها', async () => {
    const me = await api.me(), st = { ...(me.org.settings || {}) }, first = !(st.activity_types || []).length;
    const types = [...new Set([...(st.activity_types || []), ...keys.filter((k) => TEMPLATES[k])])];
    const pf = [...(st.project_fields || [])], seen = new Set(pf.map((f) => f.kind + '|' + f.label));
    for (const k of keys) for (const f of TEMPLATES[k]?.pfields || []) if (!seen.has(k + '|' + f.label)) { seen.add(k + '|' + f.label); pf.push({ key: 'p' + Math.random().toString(36).slice(2, 8), kind: k, ...f }); }
    const rec = new Set(types.flatMap((k) => TEMPLATES[k].tabs));
    const hidden = new Set(first ? OPTIONAL_TABS.map((x) => x[0]).filter((x) => !rec.has(x) && x !== 'projects') : st.hidden_tabs || []);
    if (!first) for (const k of keys) for (const t of TEMPLATES[k]?.tabs || []) hidden.delete(t);
    Object.assign(st, { activity_types: types, project_fields: pf, hidden_tabs: [...hidden] });
    if (types.length === 1) { st.project_label = TEMPLATES[types[0]].proj[0]; st.project_plural = TEMPLATES[types[0]].proj[1]; } else { delete st.project_label; delete st.project_plural; }
    await api.updateOrg(me.org.name, st);
  });

  for (const t of T) await step('فرایند «' + t.flow.name + '»', async () => {
    let L = await api.loadWorkflows(); if (L.workflows.some((w) => w.name === t.flow.name)) return;
    await api.saveWorkflow({ name: t.flow.name, description: 'نمونهٔ آماده؛ هر وقت خواستی ویرایش کن.' });
    L = await api.loadWorkflows(); const wf = L.workflows.find((w) => w.name === t.flow.name);
    const roles = await api.loadRoles();
    for (const [i, [name, kind, role]] of t.flow.stages.entries()) await api.saveStage({ workflow_id: wf.id, name, position: i, is_start: kind === 's', is_end: kind === 'e', owner_role_id: roles.find((r) => r.name === role)?.id || null });
    L = await api.loadWorkflows(); const sts = L.stages.filter((s) => s.workflow_id === wf.id).sort((a, b) => a.position - b.position);
    for (const [a, b, label] of t.flow.tr) await api.saveTransition({ workflow_id: wf.id, from_stage_id: sts[a].id, to_stage_id: sts[b].id, label });
    if (!(await api.workflowProblems(wf.id)).length) await api.setWorkflowActive(wf.id, true);
  });
  return { ok: T.length, skipped };
}
