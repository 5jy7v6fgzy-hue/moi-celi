/*mh-widget*/
// Виджеты Scriptable: сегодня, привычки, цели
module.exports=async function(KEY,SITE,args,config){
const fm=FileManager.local(),dir=fm.documentsDirectory(),Core=importModule(fm.joinPath(dir,'mh-core.js')),CFG=importModule(fm.joinPath(dir,'mh-config.js')),file=k=>fm.joinPath(dir,'mh-data-'+k.replace(/[^a-zA-Z0-9]/g,'_')+'.json');
const env={project:CFG.project,load:k=>k==='mh:key'?KEY:fm.fileExists(file(k))?JSON.parse(fm.readString(file(k))):null,save:(k,v)=>{if(k!=='mh:key')fm.writeString(file(k),JSON.stringify(v))},
 req:async(m,u,b)=>{const r=new Request(u);r.method=m;r.timeoutInterval=8;if(b){r.headers={'Content-Type':'application/json'};r.body=JSON.stringify(b)}const s=await r.loadString();let j=null;try{j=JSON.parse(s)}catch(e){}return{status:r.response.statusCode,json:j}}};
const app=new Core.App(env),act=args.widgetAction;let off=false;
if(act&&act.id&&act.id.startsWith('ck:')){const[,id,d]=act.id.split(':');app.toggle(id,d,act.isOn===undefined?undefined:act.isOn)}
try{await app.sync()}catch(e){off=true}
const c=(h,a)=>new Color(h,a===undefined?1:a),WH=c('#ffffff'),GR=c('#aaa2ae');
const w=new ListWidget();w.backgroundColor=c('#141116');w.setPadding(14,16,12,16);w.url=SITE+'#k='+KEY;w.refreshAfterDate=new Date(Date.now()+15*6e4);
const small=config.widgetFamily==='small',large=config.widgetFamily==='large',p=(args.widgetParameter||'сегодня').toLowerCase().trim();
const text=(s,t,z,col,b)=>{const x=s.addText(t);x.font=b?Font.boldSystemFont(z):Font.systemFont(z);x.textColor=col||WH;x.lineLimit=1;return x};
const head=(t,sub,plus)=>{const h=w.addStack();h.centerAlignContent();text(h,t,16,WH,1);if(sub){h.addSpacer(6);text(h,sub+(off?' ·':''),15,GR)}h.addSpacer();if(plus){const b=h.addStack();b.size=new Size(26,26);b.cornerRadius=13;b.backgroundColor=c('#e0355f');b.centerAlignContent();b.url=SITE+'#k='+KEY+'&new';const s=SFSymbol.named('plus');s.applyBoldFont();const i=b.addImage(s.image);i.imageSize=new Size(14,14);i.tintColor=WH}w.addSpacer(5)};
const none=t=>{w.addSpacer();text(w,t,15,GR);w.addSpacer()};
const today=app.today();
if(p.startsWith('прив')){const H=app.habits();head('Привычки','');if(!H.length)none('Добавьте первую привычку');
 H.slice(0,large?10:4).forEach((h,n)=>{if(n)w.addSpacer(6);const r=w.addStack();r.centerAlignContent();text(r,h.title,14);r.addSpacer();(small?h.week.slice(-3):h.week).forEach(k=>{r.addSpacer(4);const b=r.addStack();b.size=new Size(21,21);b.cornerRadius=6;b.centerAlignContent();if(k==='v'||k==='x'){b.backgroundColor=c(k==='v'?'#1f8a4c':'#c43a3f');const s=SFSymbol.named(k==='v'?'checkmark':'xmark');s.applyBoldFont();const i=b.addImage(s.image);i.imageSize=new Size(11,11);i.tintColor=WH}else{b.borderWidth=1.5;b.borderColor=k==='t'?c('#e08a1e'):c('#3a3440')}})});w.addSpacer()}
else if(p.startsWith('цел')){const G=[...app.goals(),...app.shared()].map(g=>({g,s:app.stat(g)})).sort((a,b)=>(a.s.p>=100)-(b.s.p>=100));head('Цели','',1);if(!G.length)none('Добавьте первую цель');
 const W=small?125:large?305:300;G.slice(0,large?8:3).forEach(({g,s},n)=>{if(n)w.addSpacer(7);const r=w.addStack();text(r,g.title,13);r.addSpacer();text(r,s.p+'%',13,WH,1);w.addSpacer(3);const d=new DrawContext();d.size=new Size(W,6);d.opaque=false;d.respectScreenScale=true;const bar=(x,col)=>{const q=new Path();q.addRoundedRect(new Rect(0,0,x,6),3,3);d.addPath(q);d.setFillColor(c(col));d.fillPath()};bar(W,'#332d38');if(s.p)bar(Math.max(6,W*s.p/100),['#ff6c88','#35c2b1','#9a9eff','#e0a040','#c9c0cd','#6fb0f0','#e08ad0'][Math.max(0,app.spheres().indexOf(g.sph))%7]);const i=w.addImage(d.getImage());i.imageSize=new Size(W,6)});w.addSpacer()}
else{// Кнопка-отметка на iPhone высотой 34 pt (проверено пробой), поэтому отступы меньше
 const tall=typeof Device==='undefined'||Device.screenSize().height>=852;w.setPadding(10,16,10,16);const L=app.on(today),k=i=>app.done(i.id,today),n=L.filter(k).length,N=(large?8:3)-(tall?0:1),O=[...L.filter(i=>!k(i)),...L.filter(k)];head('Сегодня',L.length?n+' из '+L.length:'',1);
 if(!L.length)none('Дел на сегодня нет');else O.slice(0,N).forEach((i,x)=>{if(x)w.addSpacer(2);const id='ck:'+i.id+':'+today;if(w.addToggle)w.addToggle(i.title,k(i),{id});else{const r=w.addStack();text(r,(k(i)?'✓ ':'○ ')+i.title,15,k(i)?GR:WH)}});w.addSpacer()}
Script.setWidget(w);if(!config.runsInWidget)await w.presentMedium();return w};
