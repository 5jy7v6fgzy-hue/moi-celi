/*mh-core*/
// Общая логика сайта и виджета. env: {load(k), save(k,v), req(method,url,body) -> {status,json}, project, now?}
(function(root){
const pad=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const D=s=>{const a=s.split('-');return new Date(+a[0],a[1]-1,+a[2])},add=(s,n)=>{const d=D(s);d.setDate(d.getDate()+n);return iso(d)};
const diff=(a,b)=>Math.round((D(b)-D(a))/864e5),dow=s=>(D(s).getDay()+6)%7+1,monday=s=>add(s,1-dow(s)),key=s=>s.replace(/-/g,'');
const AB='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const rnd=(n,ab)=>{ab=ab||'abcdefghijkmnpqrstuvwxyz23456789';const a=new Uint8Array(n*2);if(root.crypto&&root.crypto.getRandomValues)root.crypto.getRandomValues(a);else for(let i=0;i<a.length;i++)a[i]=Math.random()*256;let s='';for(const x of a)if(s.length<n&&x<Math.floor(256/ab.length)*ab.length)s+=ab[x%ab.length];return s.length<n?s+rnd(n-s.length,ab):s};
const code=()=>rnd(12,AB).replace(/(.{4})(?=.)/g,'$1-'),normCode=s=>{const c=String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');return c.length===12?c.replace(/(.{4})(?=.)/g,'$1-'):''};

// Документ: набор записей, у каждой своё время. При слиянии побеждает более поздняя запись.
class Doc{
 constructor(env,path){this.env=env;this.path=path;const s=env.load('mh:'+path)||{};this.data=s.data||{};this.dirty=new Set(s.dirty||[])}
 keep(){this.env.save('mh:'+this.path,{data:this.data,dirty:[...this.dirty]})}
 get(k){const v=this.data[k];return v&&!v.x?v:null}
 put(k,v){const o=this.data[k],t=Math.max(Date.now(),o?o.t+1:0);this.data[k]={...v,t};this.dirty.add(k);this.keep()}
 del(k){if(this.get(k))this.put(k,{x:1})}
 list(p){return Object.keys(this.data).filter(k=>k.startsWith(p)&&!this.data[k].x).map(k=>({...this.data[k],id:k.slice(p.length)}))}
 async sync(){
  if(!this.env.project)return false;
  const url=`https://firestore.googleapis.com/v1/projects/${this.env.project}/databases/(default)/documents/${this.path}`;
  const r=await this.env.req('GET',url);if(r.status!==200&&r.status!==404)throw Error('Сервер ответил '+r.status);
  this.found=r.status===200;const F=(r.json&&r.json.fields)||{},M={};for(const k in F)M[k]=F[k].stringValue;
  const ch=this.merge(M);await this.push();return ch}
 // Принять записи с сервера: {ключ: строка JSON}
 merge(M){let ch=false;for(const k in M){let v;try{v=JSON.parse(M[k])}catch(e){continue}if(!v||typeof v!=='object')continue;const o=this.data[k];if(!o||v.t>o.t){this.data[k]=v;this.dirty.delete(k);ch=true}}if(ch)this.keep();return ch}
 // Отправить свои изменения
 async push(){if(!this.env.project||!this.dirty.size)return;
  const url=`https://firestore.googleapis.com/v1/projects/${this.env.project}/databases/(default)/documents/${this.path}`;
  const all=[...this.dirty];
  for(let i=0;i<all.length;i+=40){const ks=all.slice(i,i+40),sent={},f={};ks.forEach(k=>{sent[k]=this.data[k].t;f[k]={stringValue:JSON.stringify(this.data[k])}});
   const w=await this.env.req('PATCH',url+'?'+ks.map(k=>'updateMask.fieldPaths='+k).join('&'),{fields:f});if(w.status!==200)throw Error('Сервер ответил '+w.status);
   ks.forEach(k=>{if(this.data[k].t===sent[k])this.dirty.delete(k)})}
  this.keep()}
}
const SPH=['Учёба','Здоровье','Работа','Деньги','Личное'];
class App{
 constructor(env){this.env=env;this.now=env.now||(()=>new Date());const k=env.load('mh:key');if(k)this.open(k)}
 today(){return iso(this.now())}
 spheres(){const o=this.U&&this.U.get('sph');return o&&Array.isArray(o.list)&&o.list.length?o.list.map(String):SPH}
 open(k){this.key=k;this.env.save('mh:key',k);this.U=new Doc(this.env,'u/'+k);this.pairUp()}
 create(name){this.open(rnd(24));this.U.put('me',{name,pub:rnd(8),pair:''})}
 get me(){return(this.U&&this.U.get('me'))||{name:'',pub:'',pair:''}}
 pairUp(){const c=this.me.pair;if(!c)this.P=null;else if(!this.P||this.P.path!=='p/'+c)this.P=new Doc(this.env,'p/'+c)}
 async sync(){let ch=await this.U.sync();this.pairUp();if(this.P){ch=await this.P.sync()||ch;if(this.publish())await this.P.sync()}return ch}
 // Дела
 occurs(i,d){return i.days&&i.days.length?d>=i.date&&i.days.includes(dow(d)):i.date===d}
 on(d){return this.U.list('i_').filter(i=>this.occurs(i,d)).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99')||a.c-b.c)}
 done(id,d){const l=this.U.get('l_'+id+'_'+key(d));return !!(l&&l.d)}
 toggle(id,d,to){const i=this.U.get('i_'+id);if(!i)return;const k='l_'+id+'_'+key(d),v=to===undefined?!this.done(id,d):!!to;if(v===this.done(id,d))return;
  this.U.put(k,{d:v?1:0,a:+i.amt||0,g:i.goal||'',p:+i.pts||10,n:i.title,date:d});
  if(this.P&&i.goal&&this.P.get('g_'+i.goal)){const e='e_'+id+'_'+key(d);v&&+i.amt?this.P.put(e,{goal:i.goal,v:+i.amt,date:d,by:this.me.pub}):this.P.del(e)}
  this.publish()}
 late(){const t=this.today();return this.U.list('i_').filter(i=>!(i.days&&i.days.length)&&i.date&&i.date<t&&!this.done(i.id,i.date)).sort((a,b)=>a.date.localeCompare(b.date))}
 habits(){const t=this.today(),m=monday(t);return this.U.list('i_').filter(i=>i.days&&i.days.length).sort((a,b)=>a.c-b.c).map(i=>({...i,week:[0,1,2,3,4,5,6].map(n=>{const d=add(m,n);return this.done(i.id,d)?'v':!this.occurs(i,d)?'-':d<t?'x':d===t?'t':'_'})}))}
 // Цели
 goals(){return this.U.list('g_').sort((a,b)=>a.c-b.c)}
 shared(){return this.P?this.P.list('g_').sort((a,b)=>a.c-b.c).map(g=>({...g,shared:1})):[]}
 goal(id){const u=this.U.get('g_'+id);if(u)return{...u,id};const p=this.P&&this.P.get('g_'+id);return p?{...p,id,shared:1}:null}
 entries(g){const S=g.shared?this.P:this.U,e=S.list('e_').filter(e=>e.goal===g.id);return(g.shared?e:e.concat(this.U.list('l_').filter(l=>l.d&&l.g===g.id&&l.a).map(l=>({v:l.a,date:l.date,n:l.n})))).sort((a,b)=>a.date.localeCompare(b.date)||a.t-b.t)}
 steps(g){return this.U.list('i_').filter(i=>i.goal===g.id&&!(i.days&&i.days.length)).sort((a,b)=>a.date.localeCompare(b.date)||a.c-b.c)}
 // Шаг без даты получает дату в день, когда его отметили
 mark(id,d,to){if(!d){d=this.today();this.U.put('i_'+id,{...this.strip(this.U.get('i_'+id)),date:d})}this.toggle(id,d,to)}
 stat(g){const t=this.today(),r={num:!!g.target,lvl:!!(g.target&&g.lvl)};let p;
  // Замеры: путь от первого значения к нужному, например вес
  if(r.lvl){const e=this.entries(g);r.has=e.length>0;if(!r.has){p=0;r.v=0;r.from=0;r.sub=`Цель: ${fmtN(g.target)} ${g.unit}. Запишите первый замер`}else{r.from=e[0].v;r.v=e[e.length-1].v;p=r.from===g.target?1:(r.from-r.v)/(r.from-g.target);r.sub=`${fmtN(r.v)}, цель ${fmtN(g.target)} ${g.unit}`}}
  else if(r.num){r.v=Math.round(this.entries(g).reduce((s,e)=>s+e.v,0)*100)/100;p=r.v/g.target;r.sub=`${fmtN(r.v)} из ${fmtN(g.target)} ${g.unit}`.trim()}
  else{const s=this.steps(g),k=s.filter(i=>this.done(i.id,i.date)).length;p=g.done?1:s.length?k/s.length:0;r.v=k;r.sub=s.length?`${plural(k,'шаг','шага','шагов')} из ${s.length}`:g.done?'Сделано':'Добавьте первый шаг'}
  r.p=Math.max(0,Math.min(100,Math.floor(p*100+1e-9)));r.ok=true;
  if(r.lvl&&!r.has)r.msg='';
  else if(r.p>=100)r.msg='Достигнуто';
  else if(!g.due)r.msg='';
  else if(g.due<t){r.msg='Срок прошёл';r.ok=false}
  else{const tot=diff(g.start,g.due)+1,el=Math.min(tot,diff(g.start,t)+1),ex=el/tot;r.left=diff(t,g.due)+1;
   // Сегодняшний день ещё идёт, поэтому отставание считаем по вчерашний
   const lag=(el-1)/tot-p;r.plan=ex;
   if(r.lvl){const n=Math.abs(g.target-r.v);r.week=Math.round(n/r.left*70)/10;r.ok=lag<=.1;r.msg=r.ok?'Идёте по плану':`Осталось ${fmtN(n)} ${g.unit}`}
   else if(r.num){r.day=Math.ceil((g.target-r.v)/r.left*10)/10;if(r.day>=1)r.day=Math.ceil(r.day);const n=Math.round(lag*g.target);r.ok=lag<=.03||n<1;r.msg=r.ok?'Идёте по плану':`До плана не хватает ${fmtN(n)} ${g.unit}`.trim()}
   else{r.ok=lag<=.15;r.msg=r.ok?'Идёте по плану':'Пора сделать следующий шаг'}}
  return r}
 // Игра. Лёгкие дела засчитываются сразу, остальные после отметки друга.
 friend(){return this.P?this.P.list('m_').find(m=>m.id!==this.me.pub)||null:null}
 mine(m){const e=add(m,6),f=this.friend();return this.U.list('l_').filter(l=>l.d&&l.date>=m&&l.date<=e).map(l=>{const r=this.P&&this.P.get(`r_${this.me.pub}_${l.id}`);return{n:l.n,p:l.p,date:l.date,id:l.id,ok:!f||l.p<10||!!(r&&r.ok)}})}
 theirs(m){const f=this.friend(),e=add(m,6);return f?this.P.list(`r_${f.id}_`).filter(r=>r.date>=m&&r.date<=e).map(r=>({...r,ok:r.p<10||!!r.ok})).sort((a,b)=>a.date.localeCompare(b.date)):[]}
 plan(m){let s=0;for(let n=0;n<7;n++)s+=this.on(add(m,n)).reduce((a,i)=>a+(+i.pts||10),0);return Math.max(30,Math.round(s*.8))}
 week(m){m=m||monday(this.today());const sum=a=>a.filter(x=>x.ok).reduce((s,x)=>s+x.p,0),f=this.friend(),a=this.mine(m),b=this.theirs(m),pl=f&&this.P.get(`pl_${f.id}_${key(m)}`),my=this.P&&this.P.get(`pl_${this.me.pub}_${key(m)}`);
  const cur=m===monday(this.today()),hp=(cur||!my?this.plan(m):my.v)+(f?(pl?+pl.v||30:30):0),me=sum(a),fr=sum(b);return{m,hp,me,fr,left:Math.max(0,hp-me-fr),wait:b.filter(x=>!x.ok),mywait:a.filter(x=>!x.ok).length}}
 confirm(id){const f=this.friend(),k=`r_${f.id}_${id}`,r=this.P.get(k);if(r)this.P.put(k,{...r,ok:1})}
 season(){const s=this.P&&this.P.get('season');if(!s)return null;const n=Math.floor(diff(s.start,this.today())/7)+1;return{...s,n}}
 // Скрыто ли дело от друга: само или вместе со своей целью
 secret(i){const g=i.goal&&this.U.get('g_'+i.goal);return!!(i.hide||g&&g.hide)}
 // Живой показ. s: w пишет, s записано, d сделано, пусто ничего. Возвращает, изменилось ли что-то
 tell(s,n,k){const P=this.P;if(!P||!P.found||!this.friend())return false;if(this.me.quiet&&s==='w'){s='';n=''}n=String(n||'').slice(0,160);if(!n)s='';const o=P.get('d_'+this.me.pub);if(o?o.s===s&&o.n===n:!s)return false;P.put('d_'+this.me.pub,{s,n,k:k||''});return true}
 hear(){const f=this.friend(),o=f&&this.P.get('d_'+f.id);return o&&o.s&&o.n&&typeof o.n==='string'&&Math.abs(Date.now()-o.t)<12e4?o:null}
 // Показать другу своё: имя, итоги целей, сделанные за две недели дела
 publish(){const P=this.P;if(!P)return false;const me=this.me,b=P.dirty.size;let any=false;const put=(k,v)=>{const o=P.get(k);if(o){const{t,...r}=o;if(JSON.stringify(r)===JSON.stringify(v))return}P.put(k,v);any=true};
  put('m_'+me.pub,{name:me.name});
  put('s_'+me.pub,{goals:this.goals().filter(g=>!g.hide).map(g=>{const s=this.stat(g);return{title:g.title,sph:g.sph,p:s.p,sub:s.sub}})});
  const m=monday(this.today()),from=add(m,-7);put(`pl_${me.pub}_${key(m)}`,{v:this.plan(m)});
  const td=this.today();put('td_'+me.pub,{d:td,L:this.on(td).filter(i=>!this.secret(i)).slice(0,30).map(i=>({n:i.title,k:this.done(i.id,td)?1:0}))});
  for(const l of this.U.list('l_')){if(l.date<from)continue;const k=`r_${me.pub}_${l.id}`,r=P.get(k),n=this.secret({goal:l.g,...this.U.get('i_'+l.id.split('_')[0])})?'Личное дело':l.n;if(l.d&&(!r||r.n!==n)){P.put(k,r?{...this.strip(r),n}:{n,p:l.p,date:l.date});any=true}else if(!l.d&&r){P.del(k);any=true}}
  return any||P.dirty.size>b}
 // Перенос записей текстом. Имя, ключ и код друга в него не входят.
 dump(){const u={};for(const k in this.U.data)if(k!=='me'&&!this.U.data[k].x){const{t,...o}=this.U.data[k];u[k]=o}return JSON.stringify({mh:1,u})}
 load(text){let j;text=String(text);text=text.slice(Math.max(0,text.indexOf('{')),text.lastIndexOf('}')+1);try{try{j=JSON.parse(text)}catch(e){j=JSON.parse(text.replace(/[“”„]/g,'"'))}}catch(e){throw Error('Текст скопирован не полностью. Скопируйте его ещё раз.')}
  if(!j||j.mh!==1||!j.u||typeof j.u!=='object')throw Error('Это не похоже на записи из приложения.');
  const dt=s=>s===''||/^\d{4}-\d\d-\d\d$/.test(s),st=s=>typeof s==='string'&&s.length<400,nm=n=>n===undefined||typeof n==='number'&&isFinite(n);
  const ok=(k,o)=>o&&typeof o==='object'&&(k==='sph'?Array.isArray(o.list)&&o.list.length&&o.list.every(st):/^g_[a-z0-9]+$/.test(k)?st(o.title)&&st(o.sph)&&st(o.unit)&&nm(o.target)&&dt(o.start)&&o.start&&dt(o.due):/^i_[a-z0-9]+$/.test(k)?st(o.title)&&dt(o.date)&&nm(o.amt)&&nm(o.pts)&&(o.time===undefined||/^(\d\d:\d\d)?$/.test(o.time))&&(!o.days||Array.isArray(o.days)&&o.days.every(n=>n>0&&n<8)):/^l_[a-z0-9]+_\d{8}$/.test(k)?dt(o.date)&&nm(o.a)&&nm(o.p):/^e_[a-z0-9]+$/.test(k)&&typeof o.v==='number'&&nm(o.v)&&dt(o.date));
  const K=Object.keys(j.u).filter(k=>ok(k,j.u[k]));if(!K.length)throw Error('В тексте нет записей.');
  for(const k of K){const{t,x,...o}=j.u[k];this.U.put(k,o)}this.publish();return K.filter(k=>k.startsWith('g_')).length}
 async join(c){const P=new Doc(this.env,'p/'+c);await P.sync();if(!P.get('season'))throw Error('Такого кода нет. Проверьте его у друга.');const o=P.list('m_').filter(m=>m.id!==this.me.pub);if(o.length>1)throw Error('По этому коду уже играют двое.');this.P=P;this.U.put('me',{...this.strip(this.me),pair:c});this.publish()}
 invite(prize){const c=code();this.U.put('me',{...this.strip(this.me),pair:c});this.pairUp();this.P.put('season',{start:monday(this.today()),prize});this.publish();return c}
 strip(o){const{t,id,...r}=o;return r}
}
const fmtN=n=>String(Math.round(n*100)/100).replace('.',',').replace(/\B(?=(\d{3})+(?!\d))/g,'\u00a0');
const plural=(n,a,b,c)=>{const x=n%100,y=n%10;return n+' '+(x>10&&x<15?c:y===1?a:y>1&&y<5?b:c)};
// Разбор фразы «Прочитать 6 книг до 30 июня»
const MON=['январ','феврал','март','апрел','ма','июн','июл','август','сентябр','октябр','ноябр','декабр'];
const KW=[['Учёба',/учи|изуч|прочит|книг|слов|язык|англ|курс|экзам|урок|диплом/i],['Здоровье',/бег|пробеж|трен|зарядк|похуд|кг\b|сон|спать|шаг|пройти|км|вод[ыу]|отж[аи]|йог|врач|вес/i],['Деньги',/накоп|отлож|тенге|₸|руб|\$|доллар|евро|долг|кредит|бюджет/i],['Работа',/работ|проект|клиент|портфолио|резюме|отч[её]т|бизнес|продаж|сайт/i]];
function parse(text,today){let s=' '+text.replace(/\s+/g,' ').trim()+' ',due='',m;const y=+today.slice(0,4),cut=x=>{s=s.replace(x,' ')};
 const mk=(d,mo,yr)=>{yr=yr?+yr<100?2000+ +yr:+yr:0;let dt=new Date(yr||y,mo-1,d);if(dt.getMonth()!==mo-1)return'';let r=iso(dt);if(!yr&&r<today)r=iso(new Date(y+1,mo-1,d));return r};
 if(m=s.match(/ (?:до|к) (\d{1,2}) ([а-яё]{3,})(?: (\d{4}))?(?: года?)?(?= |,|\.)/i)){const i=MON.findIndex((p,n)=>n===4?/^ма[яйю]$/i.test(m[2]):m[2].toLowerCase().startsWith(p));if(i>=0&&(due=mk(+m[1],i+1,m[3])))cut(m[0])}
 if(!due&&(m=s.match(/ (?:до|к) (\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?(?= )/))&&(due=mk(+m[1],+m[2],m[3])))cut(m[0]);
 if(!due&&(m=s.match(/ (?:до|к) конц[ау] (недели|месяца|года)(?= )/i))){const d=D(today);due=/нед/i.test(m[1])?add(monday(today),6):/мес/i.test(m[1])?iso(new Date(y,d.getMonth()+1,0)):y+'-12-31';cut(m[0])}
 if(!due&&(m=s.match(/ за (\d{1,3})? ?(дн[яей]+|день|недел[юиь]|месяц(?:а|ев)?|год(?:а)?|лет)(?= )/i))){const n=+(m[1]||1),u=m[2].toLowerCase(),d=D(today);if(/^д/.test(u))due=add(today,n-1);else if(/^н/.test(u))due=add(today,n*7-1);else{d.setMonth(d.getMonth()+(/^м/.test(u)?n:n*12));due=iso(d)}cut(m[0])}
 if(!due&&(m=s.match(/ (\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))? ?(?:-?[гғкқ][ае])? дейін(?= )/i))&&(due=mk(+m[1],+m[2],m[3])))cut(m[0]);
 if(!due&&(m=s.match(/ (\d{1,3}) (күн|апта|ай)(?:да| ішінде)(?= )/i))){const n=+m[1],d=D(today);if(m[2]==='ай'){d.setMonth(d.getMonth()+n);due=iso(d)}else due=add(today,n*(m[2]==='апта'?7:1)-1);cut(m[0])}
 const title=s.trim().replace(/[,.]$/,'');let target=0,unit='';
 if(m=s.match(/ (\d{1,3}(?:[ \u00a0]\d{3})+|\d+(?:[.,]\d+)?) ?([а-яёәғқңөұүһіa-z₸$€%]+)(?: |$)/i)){target=parseFloat(m[1].replace(/[ \u00a0]/g,'').replace(',','.'));unit=m[2];
  const w=s.slice(m.index+m[0].length-1).trim().split(' ')[0];if(/(ских|ных|ых|их)$/i.test(unit)&&/^[а-яё]+$/i.test(w))unit=w}
 const k=KW.find(k=>k[1].test(title));return{title:title&&title[0].toUpperCase()+title.slice(1),target:target>1?target:0,unit:target>1?unit:'',due,sph:k?k[0]:''}}
function parseItem(text,today){let s=' '+text.replace(/\s+/g,' ').trim()+' ',r={date:'',time:'',days:null},m;const cut=x=>{s=s.replace(x,' ')};
 if(m=s.match(/ в (\d{1,2})[:.](\d\d)(?= )/)){if(+m[1]<24&&+m[2]<60){r.time=pad(m[1])+':'+m[2];cut(m[0])}}
 if(m=s.match(/ кажд(?:ый день|ое утро|ый вечер)(?= )/i)){r.days=[1,2,3,4,5,6,7];cut(m[0])}else if(m=s.match(/ по будням(?= )/i)){r.days=[1,2,3,4,5];cut(m[0])}
 if(m=s.match(/ (сегодня|завтра|послезавтра)(?= )/i)){r.date=add(today,{сегодня:0,завтра:1,послезавтра:2}[m[1].toLowerCase()]);cut(m[0])}
 s=s.trim();r.title=s&&s[0].toUpperCase()+s.slice(1);return r}
const Core={App,Doc,parse,parseItem,iso,D,add,diff,dow,monday,key,rnd,normCode,fmtN,plural,SPH};
if(typeof module!=='undefined'&&module.exports)module.exports=Core;else root.Core=Core;
})(typeof globalThis!=='undefined'?globalThis:this);
