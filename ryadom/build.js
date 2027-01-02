// node build.js <папка с node_modules>: собирает app.js, манифест, иконки и версию кэша. Пакеты: firebase@13.5.1 preact htm esbuild playwright
const fs=require('fs'),path=require('path'),nm=path.resolve(process.argv[2]||'.','node_modules'),s=__dirname+'/';
const es=require(nm+'/esbuild'),C='А-Яа-яЁёӘәІіҢңҒғҮүҰұҚқӨөҺһ',KK=require('./src/kk.js').sort((a,b)=>b[0].length-a[0].length);
// Перевод делается при сборке: записи людей он не трогает, а забытая строка останавливает сборку
const kk=(src,f)=>{let c=es.transformSync(src,{minifyWhitespace:true,charset:'utf8'}).code;KK.forEach(([a],i)=>{const q=a.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');c=c.replace(new RegExp(`(?<![${C}])${q}(?![${C}])`,'g'),`\uE000${i}\uE001`)});const left=[...new Set(c.match(new RegExp(`[${C}][^<>\`'"$]*`,'g'))||[])];if(left.length)throw new Error(f+': нет перевода: '+left.join(' | '));return c.replace(/\uE000(\d+)\uE001/g,(_,i)=>KK[i][1])};
const lang={name:'lang',setup(b){b.onResolve({filter:/^ui-(ru|kk)$/},a=>({path:s+'src/main.js',namespace:a.path}));for(const n of['ui-ru','ui-kk']){b.onResolve({filter:/^\.\//,namespace:n},a=>{const p=path.join(s,'src',a.path);return a.path==='./logic.js'?{path:p,namespace:n}:{path:p}});b.onResolve({filter:/^[^.]/,namespace:n},a=>({path:require.resolve(a.path==='htm'?nm+'/htm':nm+'/'+a.path).replace(/\.js$/,'.js')}));b.onLoad({filter:/.*/,namespace:n},a=>{const t=fs.readFileSync(a.path,'utf8');return{contents:n==='ui-kk'?kk(t,path.basename(a.path)):t,loader:'js'}})}}};
(async()=>{
for(const f of fs.readdirSync(s))if(/^(ui-(ru|kk)|chunk-\w+)\.js$/.test(f))fs.unlinkSync(s+f);
await es.build({entryPoints:{'ui-ru':'ui-ru','ui-kk':'ui-kk'},bundle:true,splitting:true,minify:true,charset:'utf8',format:'esm',target:'safari16.2',legalComments:'eof',outdir:s,nodePaths:[nm],plugins:[lang]});
fs.writeFileSync(s+'app.js',`(()=>{let l;try{l=localStorage.ryadomLang}catch{}const e=document.createElement('script');e.type='module';e.src=l==='kk'?'ui-kk.js':'ui-ru.js';document.body.append(e)})();\n`);
// start_url намеренно не указан: так значок на экране «Домой» запоминает ссылку вместе с ключом
fs.writeFileSync(s+'manifest.webmanifest',JSON.stringify({name:'Рядом',short_name:'Рядом',lang:'ru',scope:'./',display:'standalone',background_color:'#f1f4fa',theme_color:'#f1f4fa',icons:[192,512].map(n=>({src:`icon-${n}.png`,sizes:`${n}x${n}`,type:'image/png'}))}));
const F=['./','app.css','config.js','theme.js','app.js',...fs.readdirSync(s).filter(f=>/^(ui-(ru|kk)|chunk-\w+)\.js$/.test(f)),'manifest.webmanifest','icon-192.png','icon-180.png',...fs.readdirSync(s+'fonts').filter(f=>f.endsWith('woff2')).map(f=>'fonts/'+f)];
const V=require('crypto').createHash('sha256').update(F.slice(1).map(f=>fs.existsSync(s+f)?fs.readFileSync(s+f):'').concat(fs.readFileSync(s+'index.html')).join('')).digest('hex').slice(0,10);
fs.writeFileSync(s+'sw.js',`const C='ry-${V}',F=${JSON.stringify(F)};
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))))});
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('ry-')&&x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method==='GET'&&u.origin===location.origin&&u.href.startsWith(registration.scope))e.respondWith(caches.open(C).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
`);
})().catch(e=>{console.error(e.message);process.exit(1)});
