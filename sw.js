// Service worker: il gioco funziona anche offline. Versione 202612022316
const CACHE='fronte-202612022316',FILES=["./","index.html","manifest.webmanifest","icons/apple-touch-icon.png","icons/favicon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","fonts/saira-condensed-latin-500-normal.woff2","fonts/saira-condensed-latin-700-normal.woff2","fonts/saira-condensed-latin-800-normal.woff2","fonts/saira-latin-400-normal.woff2","fonts/saira-latin-600-normal.woff2"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
// la pagina si prende dalla rete se c'è (così gli aggiornamenti arrivano subito), altrimenti dalla cache
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const u=new URL(e.request.url);if(u.origin!==location.origin)return;
  if(e.request.mode==='navigate'||u.pathname.endsWith('.html')){e.respondWith(fetch(e.request).then(r=>{const k=r.clone();caches.open(CACHE).then(c=>c.put(e.request,k));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))));return}
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))});
