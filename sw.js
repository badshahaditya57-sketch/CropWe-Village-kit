const V='cropwe-intelligence-cards-1',FILES=['./','polish.css','cropwe-fields.svg','index.html','app.js','v2.js','v3.js','v2.css','v3.css','manifest.json','icon.svg','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
e.respondWith(caches.match(r).then(c=>c||fetch(r).then(n=>{if(n.ok){const k=n.clone();caches.open(V).then(x=>x.put(r,k))}return n}).catch(()=>r.mode==='navigate'?caches.match('index.html'):Response.error())))});
