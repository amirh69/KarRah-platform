// تحلیل مسیر حیاتی و نمودار جریان کارهای یک پروژه (بدون وابستگی به رابط؛ قابل آزمایش جدا)
// وظیفه: {id, title, est_days, due_date, unassigned, done}  وابستگی: {task_id, depends_on_id}

// فقط کارهای ناتمام حساب می‌شوند؛ کار تأییدشده صفر روز است.
// slack = چند روز می‌شود یک کار دیر شود بی‌آنکه پایان پروژه عقب بیفتد. slack = ۰ یعنی حیاتی.
export function analyze(tasks, deps, today = '') {
  const T = {}, need = {}, users = {};
  tasks.forEach((t) => { T[t.id] = t; need[t.id] = []; users[t.id] = []; });
  deps.forEach((d) => { if (T[d.task_id] && T[d.depends_on_id] && d.task_id !== d.depends_on_id) { need[d.task_id].push(d.depends_on_id); users[d.depends_on_id].push(d.task_id); } });
  const rem = (id) => !T[id].done, dur = (id) => (rem(id) ? Math.max(1, T[id].est_days || 1) : 0);
  const ef = {}, ls = {}, busy = {};
  const EF = (id) => { if (ef[id] != null) return ef[id]; if (busy[id]) return 0; busy[id] = true; let es = 0; need[id].forEach((n) => { es = Math.max(es, EF(n)); }); busy[id] = false; return (ef[id] = es + dur(id)); };
  const LS = (id, L) => { if (ls[id] != null) return ls[id]; if (busy[id]) return L; busy[id] = true; let lf = L; users[id].forEach((u) => { if (rem(u)) lf = Math.min(lf, LS(u, L)); }); busy[id] = false; return (ls[id] = lf - dur(id)); };
  let L = 0; tasks.forEach((t) => { if (rem(t.id)) L = Math.max(L, EF(t.id)); });
  const info = {};
  tasks.forEach((t) => {
    if (!rem(t.id)) { info[t.id] = { done: true, waiting: [], critical: false, ready: false, slack: 0, es: 0, ef: 0, downstream: 0 }; return; }
    const es = EF(t.id) - dur(t.id), slack = LS(t.id, L) - es, waiting = need[t.id].filter(rem);
    const seen = {}; (function walk(id) { users[id].forEach((u) => { if (rem(u) && !seen[u]) { seen[u] = true; walk(u); } }); })(t.id);
    info[t.id] = { done: false, waiting, critical: slack === 0, ready: waiting.length === 0, slack, es, ef: es + dur(t.id), downstream: Object.keys(seen).length };
  });
  const remaining = tasks.filter((t) => rem(t.id)), crit = remaining.filter((t) => info[t.id].critical).sort((a, b) => info[a.id].es - info[b.id].es);
  return {
    info, days: L, total: tasks.length, doneCount: tasks.length - remaining.length, critical: crit,
    now: crit.filter((t) => info[t.id].ready),
    chokes: remaining.filter((t) => info[t.id].downstream >= 2).sort((a, b) => info[b.id].downstream - info[a.id].downstream).slice(0, 3),
    late: today ? remaining.filter((t) => t.due_date && t.due_date < today) : [],
  };
}

// چینش لایه‌ای: ستون هر کار = طولانی‌ترین زنجیرهٔ پیش‌نیازهایش (چپ‌به‌راست؛ در صفحهٔ راست‌به‌چپ پیش‌نیازها سمت راست می‌آیند)
export function layout(tasks, deps) {
  const need = {}; tasks.forEach((t) => (need[t.id] = []));
  deps.forEach((d) => { if (need[d.task_id] && need[d.depends_on_id]) need[d.task_id].push(d.depends_on_id); });
  const col = {}, busy = {};
  const C = (id) => { if (col[id] != null) return col[id]; if (busy[id]) return 0; busy[id] = true; let c = 0; need[id].forEach((n) => { c = Math.max(c, C(n) + 1); }); busy[id] = false; return (col[id] = c); };
  tasks.forEach((t) => C(t.id));
  const cols = []; tasks.forEach((t) => { (cols[col[t.id]] = cols[col[t.id]] || []).push(t); });
  // ترتیب سطر در هر ستون: میانگین سطر پیش‌نیازها (کاهش تقاطع پیکان‌ها)
  const row = {};
  cols.forEach((list, ci) => {
    if (ci > 0) list.sort((a, b) => avg(need[a.id], row) - avg(need[b.id], row));
    list.forEach((t, i) => { row[t.id] = i; });
  });
  return { col, row, ncols: cols.length, nrows: Math.max(1, ...cols.map((c) => c.length)) };
}
const avg = (ids, row) => (ids.length ? ids.reduce((s, i) => s + (row[i] || 0), 0) / ids.length : 0);

const NS = 'http://www.w3.org/2000/svg';
const el = (n, a = {}, kids = []) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); kids.forEach((c) => e.append(c)); return e; };
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

// برگرداندن عنصر SVG. opts: {sub(t)→متن زیر عنوان، selected، onPick(t)، toFa}
export function drawGraph(tasks, deps, an, opts = {}) {
  const W = 168, H = 62, GX = 56, GY = 18, P = 12, toFa = opts.toFa || String;
  const lay = layout(tasks, deps), width = lay.ncols * (W + GX) - GX + 2 * P, height = lay.nrows * (H + GY) - GY + 2 * P;
  // راست‌به‌چپ: ستون ۰ سمت راست
  const pos = (t) => ({ x: width - P - W - lay.col[t.id] * (W + GX), y: P + lay.row[t.id] * (H + GY) });
  const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': 'نمودار جریان کارها', style: 'max-width:none;display:block' });
  svg.append(el('defs', {}, [el('marker', { id: 'ar', viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 7, markerHeight: 7, orient: 'auto' }, [el('path', { d: 'M0 0L8 4L0 8z', fill: '#8a93a0' })])]));
  const byId = {}; tasks.forEach((t) => (byId[t.id] = t));
  deps.forEach((d) => {
    const a = byId[d.depends_on_id], b = byId[d.task_id]; if (!a || !b) return;
    const pa = pos(a), pb = pos(b), x1 = pa.x, y1 = pa.y + H / 2, x2 = pb.x + W, y2 = pb.y + H / 2, mx = (x1 + x2) / 2;
    const hot = an.info[a.id]?.critical && an.info[b.id]?.critical;
    svg.append(el('path', { d: `M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2 + 2} ${y2}`, fill: 'none', stroke: hot ? '#c0392b' : '#8a93a0', 'stroke-width': hot ? 2 : 1.3, 'marker-end': 'url(#ar)', class: 'edge' }));
  });
  tasks.forEach((t) => {
    const p = pos(t), i = an.info[t.id], sel = opts.selected === t.id;
    const g = el('g', { class: 'node' + (sel ? ' sel' : ''), transform: `translate(${p.x},${p.y})`, tabindex: 0, role: 'button', 'aria-label': t.title, 'data-id': t.id, style: 'cursor:pointer' });
    const stroke = i.critical ? '#c0392b' : t.unassigned ? '#b9770e' : '#9aa5b1';
    if (sel) g.append(el('rect', { x: -4, y: -4, width: W + 8, height: H + 8, rx: 13, fill: 'none', stroke: '#0b6b8a', 'stroke-width': 3 }));
    g.append(el('rect', { width: W, height: H, rx: 10, fill: i.done ? '#e7f4ea' : '#fff', stroke, 'stroke-width': i.critical ? 2.4 : 1.3, 'stroke-dasharray': t.unassigned ? '5 3' : '0' }));
    const tx = (y, s, a = {}) => { const e = el('text', { x: W - 10, y, 'text-anchor': 'start', direction: 'rtl', 'font-size': 12.5, fill: '#1c2530', ...a }); e.textContent = s; return e; };
    const t1 = tx(22, clip(t.title, 24), { 'font-weight': 700 }); t1.setAttribute('text-anchor', 'start'); t1.setAttribute('x', W - 10);
    g.append(t1);
    const sub = el('text', { x: W - 10, y: 42, 'font-size': 11, fill: '#5b6673', direction: 'rtl' }); sub.textContent = clip(opts.sub ? opts.sub(t) : '', 28); g.append(sub);
    const tag = i.done ? '✓ تأیید شد' : i.critical ? 'حیاتی' : i.slack ? toFa(i.slack) + ' روز فرجه' : '';
    if (tag) { const tg = el('text', { x: W - 10, y: 56, 'font-size': 10.5, fill: i.done ? '#1e7b34' : i.critical ? '#c0392b' : '#5b6673', direction: 'rtl' }); tg.textContent = tag; g.append(tg); }
    g.addEventListener('click', () => opts.onPick?.(t)); g.addEventListener('keydown', (e) => { if (e.key === 'Enter') opts.onPick?.(t); });
    svg.append(g);
  });
  return svg;
}
