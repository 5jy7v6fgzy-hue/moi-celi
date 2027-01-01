// node build.js <папка с node_modules>: собирает app.js, манифест, иконки и версию кэша. Пакеты: firebase@13.5.1 preact htm esbuild playwright
const fs=require('fs'),path=require('path'),nm=path.resolve(process.argv[2]||'.','node_modules'),s=__dirname+'/';
require(nm+'/esbuild').buildSync({entryPoints:[s+'src/main.js'],bundle:true,minify:true,format:'iife',target:'safari16',legalComments:'eof',outfile:s+'app.js',nodePaths:[nm]});
// start_url намеренно не указан: так значок на экране «Домой» запоминает ссылку вместе с ключом
fs.writeFileSync(s+'manifest.webmanifest',JSON.stringify({name:'Рядом',short_name:'Рядом',lang:'ru',scope:'./',display:'standalone',background_color:'#e9edf5',theme_color:'#e9edf5',icons:[192,512].map(n=>({src:`icon-${n}.png`,sizes:`${n}x${n}`,type:'image/png'}))}));
const F=['./','app.css','config.js','app.js','manifest.webmanifest','icon-192.png','icon-180.png',...fs.readdirSync(s+'fonts').filter(f=>f.endsWith('woff2')).map(f=>'fonts/'+f)];
const V=require('crypto').createHash('sha256').update(F.slice(1).map(f=>fs.existsSync(s+f)?fs.readFileSync(s+f):'').concat(fs.readFileSync(s+'index.html')).join('')).digest('hex').slice(0,10);
fs.writeFileSync(s+'sw.js',`const C='ry-${V}',F=${JSON.stringify(F)};
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))))});
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('ry-')&&x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method==='GET'&&u.origin===location.origin&&u.href.startsWith(registration.scope))e.respondWith(caches.open(C).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
`);
