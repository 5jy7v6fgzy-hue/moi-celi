// Google Apps Script: раз в 15 минут переносит запланированных клиентов и встречи в «Рядом». Таблицы и календарь только читает.
// Вставить на script.google.com, заполнить три строки ниже и один раз запустить setup. Ссылку и номера таблиц в репозиторий не класть.
var LINK = '';      // «Моя ссылка» из приложения
var GROUP = '';     // номер таблицы менеджеров
var FOUNDERS = '';  // номер таблицы основателей
var PROJECT = 'moi-celi-be912', TZ = 'Asia/Almaty';

function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sync') ScriptApp.deleteTrigger(t) });
  ScriptApp.newTrigger('sync').timeBased().everyMinutes(15).create();
  sync();
}
function sync() {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(1000)) return;
  try {
    var errs = [];
    [syncClients, syncCalendar].forEach(function (f) { try { f() } catch (e) { errs.push(f.name + ': ' + e.message) } });
    if (errs.length) throw new Error(errs.join('; '));
  } finally { lock.releaseLock() }
}

/* Клиенты */
function syncClients() {
  var now = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), f = SpreadsheetApp.openById(FOUNDERS), g = SpreadsheetApp.openById(GROUP), me = key(), names = (read(me.k).n) || {};
  var props = PropertiesService.getScriptProperties(), seen = JSON.parse(props.getProperty('seen') || '{}');
  var r = collect({ ulan: vals(f, 'Ұлан'), china: vals(f, 'Чина'), sabina: vals(g, 'Сабина'), nurhan: vals(g, 'Нұрхан') }, now, seen, names);
  var months = {}, fin = vals(f, 'Финансы'), y = String(fin[1] && fin[1][1] || now.slice(0, 4));
  for (var i = 4; i < 16 && i < fin.length; i++) months[y + '-' + ('0' + (i - 3)).slice(-2)] = { s: money(fin[i][1]) };
  write(derive(me.k, 'clients'), { list: r.list, months: months, at: Date.now() });
  props.setProperty('seen', JSON.stringify(r.seen));
}
function vals(ss, name) {
  var s = ss.getSheets().filter(function (x) { return x.getName().trim() === name })[0]; if (!s) throw new Error('нет листа ' + name);
  return s.getDataRange().getDisplayValues();
}
function money(s) { return Number(String(s).replace(/[^\d,.-]/g, '').replace(',', '.')) || 0 }
// Дата из ячейки: 15.01.2027, 4.1.2027, 30.12 (ближайший год) или число дней, если у ячейки слетел формат
function date(s, now) {
  s = String(s || '').trim(); var m = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/.exec(s), p = function (n) { return ('0' + n).slice(-2) };
  if (/^4\d{4}$/.test(s)) return new Date((Number(s) - 25569) * 864e5).toISOString().slice(0, 10);
  if (!m || m[2] < 1 || m[2] > 12 || m[1] < 1 || m[1] > 31) return '';
  if (m[3]) return m[3] + '-' + p(m[2]) + '-' + p(m[1]);
  var best = ''; [-1, 0, 1].forEach(function (k) { var d = (Number(now.slice(0, 4)) + k) + '-' + p(m[2]) + '-' + p(m[1]); if (!best || Math.abs(new Date(d) - new Date(now)) < Math.abs(new Date(best) - new Date(now))) best = d }); return best;
}
function phone(s) { var d = s.replace(/\D/g, ''); return d.length === 10 ? '+7' + d : d.length === 11 && /^[78]/.test(d) ? '+7' + d.slice(1) : d.length > 11 && d.length < 16 ? '+' + d : '' }
function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) }
// Берём имя, дату, что сделать, итог, телефон и поля из info. Комментарии, заметки, долги, доход и оплата не переносятся.
function collect(t, now, old, names) {
  var list = [], seen = {}, from = now.slice(0, 7) + '-01', ids = {};
  function col(rows, re) { var h = (rows && rows[0]) || []; for (var i = 0; i < h.length; i++) if (re.test(String(h[i]).trim())) return i; return -1 }
  function info(v, r, a) { return a.map(function (x) { var c = col(v, x[1]), t = c < 0 ? '' : String(r[c] || '').trim(); return { k: x[0], v: x[2] === 1 ? date(t, now) : x[2] === 3 ? phone(t) : t.slice(0, 60) } }).filter(function (x) { return x.v }) }
  function push(w, name, salt, s, d, r, i, g) { name = String(name || '').replace(/[+\d][\d\s()‪‬-]{8,}/g, '').trim(); if (!name) return; if (r && !(d >= from)) return; var id = hash(w + name + salt); if (ids[id]) id += 'x' + (++ids[id]); else ids[id] = 1; list.push({ id: id, t: name.slice(0, 60), w: w, s: s, d: d, r: r || '', i: i, g: g || 0 }) }
  var A = names.a || 'Ұлан', B = names.b || 'Чина';
  var n, d, res, st, et;
  (function (v) { n = 0; d = col(v, /^Заявка береміз/); res = col(v, /^Результат/); var sale = col(v, /^Дата продажи/); if (d < 0) throw new Error('в листе Ұлан нет столбца с датой заявки');
    v.slice(1).forEach(function (r) { var x = date(r[d], now), txt = String(r[res] || ''), k = hash(r[n] + r[sale]), fin = ''; if (!x) return; if (x > now) seen[k] = hash(txt); else { if (old[k]) seen[k] = old[k]; if (txt && old[k] !== hash(txt)) fin = /одоб/i.test(txt) ? 'Одобрено' : /отказ/i.test(txt) ? 'Отказ' : '' } push(A, r[n], r[sale], 'Подать заявку', x, fin, info(v, r, [['Телефон', /^Номер/, 3], ['Дата продажи', /^Дата продажи/, 1], ['Фаза', /^Фаза/]])) }) })(t.ulan);
  (function (v) { n = 0; d = col(v, /^Дата заявки/); et = col(v, /^Этап/); st = col(v, /^Статус/); if (d < 0 || et < 0) throw new Error('в листе Чина нет столбца с датой заявки');
    v.slice(1).forEach(function (r) { var x = date(r[d], now), e = String(r[et]).trim(), s = String(r[st] || '').trim(), f = info(v, r, [['Телефон', /^Номер/, 3], ['Город', /^Город/], ['Откуда', /^Откуда/], ['Этап', /^Этап/], ['Статус', /^Статус/], ['Дата связи', /^Дата связи/, 1]]); if (x > now || (x && /^Потенциал/.test(e))) push(B, r[n], r[d], 'Подать заявку', x, '', f); else if (/^Одобрен/.test(e)) push(B, r[n], r[d], 'Подать заявку', x, 'Одобрено', f); else if (/^Скоро/.test(s)) push(B, r[n], r[d], 'Скоро подать', '', '', f); else if (x && /подана/.test(e)) push(B, r[n], r[d], 'Подать заявку', x, 'Заявка подана', f) }) })(t.china);
  [['Сабина', t.sabina], ['Нұрхан', t.nurhan]].forEach(function (q) { var v = q[1], c = col(v, /^Следующий контакт/); n = 0; d = col(v, /^Заявка/); st = col(v, /^Статус/); if (st < 0) throw new Error('в листе ' + q[0] + ' нет статуса');
    v.slice(1).forEach(function (r) { var s = String(r[st]).trim(), a = date(r[c], now), b = date(r[d], now), add = col(v, /^Дата добавления/), f = info(v, r, [['Телефон', /^Номер/, 3], ['Город', /^Город/], ['Откуда', /^Откуда/], ['Статус', /^Статус/], ['Добавлен', /^Дата добавления/, 1]]); if (/^Отказ/.test(s)) return; if (/^Одобрен/.test(s)) return push(q[0], r[n], r[add], 'Подать заявку', b || a, 'Одобрено', f, 1); if (a) push(q[0], r[n], r[add], 'Связаться', a, '', f, 1); else if (s) push(q[0], r[n], r[add], 'Подать заявку', b, '', f, 1) }) });
  return { list: list, seen: seen };
}

/* Календарь */
function syncCalendar() {
  var me = key(), ev = {};
  CalendarApp.getDefaultCalendar().getEvents(new Date(Date.now() - 7 * 864e5), new Date(Date.now() + 60 * 864e5)).forEach(function (x) { var d = Utilities.formatDate(x.getStartTime(), TZ, 'yyyy-MM-dd'); (ev[d] = ev[d] || []).push({ h: x.isAllDayEvent() ? '' : Utilities.formatDate(x.getStartTime(), TZ, 'HH:mm'), t: clean(x.getTitle()) }) });
  write(me.p, { ev: ev, 'src.cal': Date.now() });
}
// Телефоны из названий встреч не переносятся
function clean(s) { return String(s || '').replace(/[+\d][\d\s()‪‬-]{8,}\d/g, '').replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim() }

/* Связь с хранилищем */
function key() { var m = /k=([a-z0-9]{24})&w=([ab])&p=([a-z0-9]{24})/.exec(LINK); if (!m) throw new Error('вставьте свою ссылку в LINK'); return { k: m[1], w: m[2], p: m[3] } }
function derive(k, name) { var AB = 'abcdefghijkmnpqrstuvwxyz23456789'; return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, k + ':' + name, Utilities.Charset.UTF_8).slice(0, 24).map(function (x) { return AB[(x + 256) % 32] }).join('') }
function url(id) { return 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/u/' + id }
function enc(v) { if (v === null || v === undefined) return { nullValue: null }; if (typeof v === 'string') return { stringValue: v }; if (typeof v === 'boolean') return { booleanValue: v }; if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }; if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } }; var f = {}; Object.keys(v).forEach(function (k) { f[k] = enc(v[k]) }); return { mapValue: { fields: f } } }
function dec(v) { if ('mapValue' in v) { var o = {}, f = v.mapValue.fields || {}; Object.keys(f).forEach(function (k) { o[k] = dec(f[k]) }); return o } if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec); if ('integerValue' in v) return Number(v.integerValue); if ('doubleValue' in v) return v.doubleValue; if ('booleanValue' in v) return v.booleanValue; return 'stringValue' in v ? v.stringValue : null }
function read(id) { var r = UrlFetchApp.fetch(url(id), { muteHttpExceptions: true }); if (r.getResponseCode() === 404) return {}; if (r.getResponseCode() !== 200) throw new Error('хранилище ответило ' + r.getResponseCode()); return dec({ mapValue: { fields: JSON.parse(r.getContentText()).fields || {} } }) }
// Меняет только перечисленные поля, остальное в документе не трогает
function write(id, o) {
  var f = {}, q = Object.keys(o).map(function (k) { var p = k.split('.'); if (p.length === 2) { f[p[0]] = f[p[0]] || {}; f[p[0]][p[1]] = o[k] } else f[k] = o[k]; return 'updateMask.fieldPaths=' + encodeURIComponent(k) }).join('&');
  var r = UrlFetchApp.fetch(url(id) + '?' + q, { method: 'patch', contentType: 'application/json', payload: JSON.stringify(enc(f).mapValue), muteHttpExceptions: true }); if (r.getResponseCode() !== 200) throw new Error('хранилище ответило ' + r.getResponseCode());
}
