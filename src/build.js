// Costruisce il gioco: index.html (artifact, font Google) oppure dist/ (GitHub Pages, font locali, app installabile)
const fs=require('fs'),path=require('path');
const DIR=__dirname,rd=f=>fs.readFileSync(path.join(DIR,f),'utf8');
const NM=fs.existsSync(path.join(DIR,'node_modules'))?path.join(DIR,'node_modules'):path.join(DIR,'..','node_modules');
let h=rd('index.src.html');
h=h.replace('/*MAP*/',()=>rd('map.json')).replace('/*LOGIC*/',()=>rd('logic.js'));
if(process.env.DEBUG)h=h.replace('/*DEBUG*/',"window.__fm={draw:()=>draw(),flush:()=>flush(),hud:()=>hud(),g:()=>g,view:()=>view,tap:(x,y)=>tap(x,y),toScreen:c=>[view.x+(c%M.W+.5)*view.z,view.y+(((c/M.W)|0)+.5)*view.z],Logic};");
if(process.env.DIST){
  const out=process.env.DIST;fs.mkdirSync(path.join(out,'fonts'),{recursive:true});
  const F=[['saira','Saira',400],['saira','Saira',600],['saira-condensed','Saira Condensed',500],['saira-condensed','Saira Condensed',700],['saira-condensed','Saira Condensed',800]];
  let css='';for(const[pkg,fam,w]of F){const f=`${pkg}-latin-${w}-normal.woff2`;
    fs.copyFileSync(path.join(NM,'@fontsource',pkg,'files',f),path.join(out,'fonts',f));
    css+=`@font-face{font-family:'${fam}';font-weight:${w};font-style:normal;font-display:swap;src:url(fonts/${f}) format('woff2')}\n`}
  h=h.replace(/<link rel="preconnect"[^\n]*\n/,'').replace(/<link href="https:\/\/fonts\.googleapis\.com[^\n]*\n/,
    `<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#0f2b4a">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n<meta name="apple-mobile-web-app-title" content="Fronte Mondiale">\n<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">\n<link rel="icon" type="image/png" href="icons/favicon.png">\n<style>\n${css}</style>\n`);
  h=h.replace('/*DIST*/false','true');
  const ver=new Date().toISOString().replace(/\D/g,'').slice(0,12);
  fs.writeFileSync(path.join(out,'index.html'),h);
  fs.writeFileSync(path.join(out,'manifest.webmanifest'),JSON.stringify({name:'Fronte Mondiale',short_name:'Fronte',description:'Gioco di strategia sulla mappa reale del mondo',lang:'it',
    start_url:'./',scope:'./',display:'fullscreen',orientation:'any',background_color:'#0f2b4a',theme_color:'#0f2b4a',
    icons:[{src:'icons/icon-192.png',sizes:'192x192',type:'image/png'},{src:'icons/icon-512.png',sizes:'512x512',type:'image/png'},{src:'icons/icon-maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]},null,2));
  const files=['./','index.html','manifest.webmanifest',...fs.readdirSync(path.join(out,'icons')).map(f=>'icons/'+f),...fs.readdirSync(path.join(out,'fonts')).map(f=>'fonts/'+f)];
  fs.writeFileSync(path.join(out,'sw.js'),`// Service worker: il gioco funziona anche offline. Versione ${ver}
const CACHE='fronte-${ver}',FILES=${JSON.stringify(files)};
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
// la pagina si prende dalla rete se c'è (così gli aggiornamenti arrivano subito), altrimenti dalla cache
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const u=new URL(e.request.url);if(u.origin!==location.origin)return;
  if(e.request.mode==='navigate'||u.pathname.endsWith('.html')){e.respondWith(fetch(e.request).then(r=>{const k=r.clone();caches.open(CACHE).then(c=>c.put(e.request,k));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))));return}
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))});
`);
  console.log('dist',out,(h.length/1024).toFixed(0)+' KB',ver);
}else{fs.writeFileSync(process.env.OUT||path.join(DIR,'index.html'),h);console.log((h.length/1024).toFixed(0)+' KB')}
