// Хранилище: общий документ пары, живой набор, клиенты, самочувствие и личный документ. Доступ даёт только длинный ключ из ссылки.
import { initializeApp } from 'firebase/app';
import { initializeFirestore, doc, onSnapshot, setDoc, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, waitForPendingWrites, terminate, clearIndexedDbPersistence } from 'firebase/firestore';
const AB = 'abcdefghijkmnpqrstuvwxyz23456789';
export const rnd = n => { let s = ''; while (s.length < n) for (const x of crypto.getRandomValues(new Uint8Array(n))) if (s.length < n) s += AB[x % 32]; return s };
// Производный ключ: по нему нельзя узнать основной. Так же считает google-script.js
export const derive = async (key, name) => { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key + ':' + name))); return [...h].slice(0, 24).map(x => AB[x % 32]).join('') };
const LS = 'ryadom';
export const parse = s => { const m = /k=([a-z0-9]{24})&w=([ab])&p=([a-z0-9]{24})/.exec(s || ''); return m && { k: m[1], w: m[2], p: m[3] } };
export const link = x => location.origin + location.pathname + `#k=${x.k}&w=${x.w}&p=${x.p}`;
export const KK = 'Қазақша', RU = 'Русский';
export const remember = x => { try { localStorage[LS] = JSON.stringify(x); delete localStorage.ryadomOut } catch { } };
// После выхода ссылка в адресе сама не впускает: значок на экране «Домой» хранит её, поэтому вход только по кнопке
export let held = null;
export const ident = () => { const h = parse(location.hash); try { if (localStorage.ryadomOut) { held = h; history.replaceState(null, '', location.pathname); return null } if (h) { remember(h); return h } return JSON.parse(localStorage[LS] || 'null') } catch { return h } };
export async function close() {
  live({ on: '', t: '' }); const late = new Promise(r => setTimeout(() => r('late'), 8000));
  if (await Promise.race([waitForPendingWrites(db), late]) === 'late') return false;
  localStorage.ryadomOut = '1'; for (const k of [LS, 'ryadomFp', 'ryadomPic']) delete localStorage[k];
  try { await terminate(db); await clearIndexedDbPersistence(db) } catch { }
  location.replace(location.pathname); return true;
}
export const S = { m: { e: {} }, l: {}, c: {}, h: {}, p: {}, ready: false, online: navigator.onLine, err: '' };
const subs = new Set(); export const listen = f => (subs.add(f), () => subs.delete(f)); const emit = () => subs.forEach(f => f());
let db, refs = {}; export let me = null;
export const other = () => me.w === 'a' ? 'b' : 'a';
export async function open(x) {
  me = x; history.replaceState(history.state, '', '#' + link(x).split('#')[1]);
  const app = initializeApp({ projectId: window.CFG.project, apiKey: 'none' }), o = { experimentalAutoDetectLongPolling: true, ignoreUndefinedProperties: true };
  try { db = initializeFirestore(app, { ...o, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }) } catch { db = initializeFirestore(app, { ...o, localCache: memoryLocalCache() }) }
  const ids = { m: x.k, l: await derive(x.k, 'live'), c: await derive(x.k, 'clients'), h: await derive(x.k, 'health'), p: x.p };
  for (const k in ids) { refs[k] = doc(db, 'u', ids[k]);
    onSnapshot(refs[k], s => { const d = s.data() || {}; S[k] = k === 'm' ? { ...d, e: d.e || {} } : d; if (k === 'm' && (s.exists() || !s.metadata.fromCache)) S.ready = true; emit() }, e => { S.err = e.code || 'ошибка'; emit() }) }
  const beat = () => document.visibilityState === 'visible' && live({});
  beat(); setInterval(beat, 25e3); setInterval(emit, 20e3); document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' ? beat() : live({ on: '', t: '' }));
  for (const n of ['online', 'offline']) addEventListener(n, () => { S.online = navigator.onLine; emit() });
}
const save = (k, v) => setDoc(refs[k], v, { merge: true }).catch(e => { S.err = e.code || 'ошибка'; emit() });
export const put = (id, v) => save('m', { e: { [id]: { ...v, ts: Date.now() } } });
export const meta = v => save('m', v);
export const health = v => save('h', { [me.w]: v });
export const priv = v => save('p', v);
// Живой набор: не чаще трёх раз в секунду, последняя буква доходит всегда
let wait, last = {};
export function live(v) { last = { ...last, ...v }; const send = () => { wait = null; save('l', { [me.w]: { on: '', t: '', ...last, at: Date.now() } }) }; if (!wait) wait = setTimeout(send, 330) }
export const friend = () => { const f = S.l[other()]; return f && Date.now() - f.at < 7e4 ? f : null };
