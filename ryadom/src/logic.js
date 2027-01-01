// Чистая логика без экрана: даты, прогресс, недели, клиенты
const pad = n => String(n).padStart(2, '0');
export const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const D = s => { const a = s.split('-'); return new Date(+a[0], a[1] - 1, +(a[2] || 1)) };
export const add = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d) };
export const diff = (a, b) => Math.round((D(b) - D(a)) / 864e5);
export const monday = s => add(s, -((D(s).getDay() + 6) % 7));
export const MON = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
export const MONg = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const day = (s, y) => D(s).getDate() + ' ' + MONg[D(s).getMonth()] + (y && s.slice(0, 4) !== y ? ' ' + s.slice(0, 4) : '');
export const plural = (n, a, b, c) => { const x = Math.abs(n) % 100, y = x % 10; return x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c };
export const addMonth = (p, n) => { const d = new Date(+p.slice(0, 4), +p.slice(5, 7) - 1 + n, 1); return iso(d).slice(0, 7) };
export const list = (e, k) => Object.entries(e).filter(([, v]) => v && v.k === k && !v.del).map(([id, v]) => ({ id, ...v }));
export const round = x => Math.round(x * 100) / 100;
export function goals(e) {
  const logs = list(e, 'log'), sum = {}; for (const l of logs) sum[l.g] = (sum[l.g] || 0) + l.v;
  return list(e, 'goal').map(g => { const m = g.m || 1, n = round(Math.max(0, (g.n || 0) + (sum[g.id] || 0))); return { ...g, m, n, step: g.step || 1, done: n >= m, pct: Math.min(100, Math.round(n / m * 100)) } }).sort((a, b) => a.at - b.at);
}
// Дни с прогрессом: {день: {a:[что сделано], b:[...]}}
export function days(e) {
  const r = {}, put = (d, w, t) => { const x = r[d] = r[d] || { a: [], b: [] }; if (!x[w].includes(t)) x[w].push(t) };
  for (const l of list(e, 'log')) if (l.v > 0 && e[l.g] && !e[l.g].del) put(l.d, l.w, e[l.g].t);
  for (const t of list(e, 'task')) if (t.ok) for (const w of t.w === 'ab' ? ['a', 'b'] : [t.w]) put(t.ok, w, t.t);
  return r;
}
export const late = (t, now) => !t.ok && t.due && t.due < now ? diff(t.due, now) : 0;
// Клиенты из таблиц: [{t имя, w кто ведёт, s что сделать, d дата, r итог}]
export function clients(l, now) {
  const wk = add(monday(now), 7), m = now.slice(0, 7), g = [['Просрочено', []], ['На этой неделе', []], ['Позже в этом месяце', []], ['В следующих месяцах', []], ['Без даты', []], ['Сделано в этом месяце', []]];
  for (const x of [...l].sort((a, b) => (a.d || '9') < (b.d || '9') ? -1 : 1)) {
    if (x.r) { if ((x.d || '').slice(0, 7) === m) g[5][1].push(x) } else if (!x.d) g[4][1].push(x); else if (x.d < now) g[0][1].push(x); else if (x.d < wk) g[1][1].push(x); else if (x.d.slice(0, 7) === m) g[2][1].push(x); else g[3][1].push(x);
  }
  return g.filter(x => x[1].length);
}
export const monthPlan = (l, m) => { const x = l.filter(c => (c.d || '').slice(0, 7) === m); return { n: x.length, d: x.filter(c => c.r).length } };
export const num = n => String(round(n)).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
