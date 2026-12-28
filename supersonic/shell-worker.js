// Cache only the public application shell. Audio, API requests and sessions bypass this worker.
const nameTag='supersonic-shell-19';
const base=self.registration.scope;
const assets=['./','day-tall.webp','day-wide.webp','night-tall.webp','night-wide.webp','app.js?v=19','styles.css?v=19','icon.svg?v=4','icon.svg?v=9',
  'rocket-180.png','rocket-192.png','rocket-512.png','manifest.webmanifest?v=13'].map(s=>new URL(s,base).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(nameTag);
  await cache.addAll(assets.map(url=>new Request(url,{cache:'reload',credentials:'omit'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith('supersonic-shell-')&&k!==nameTag)await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||!url.href.startsWith(base)||req.headers.has('range')||req.headers.has('authorization'))return;
  if(req.mode==='navigate' && [base,base+'index.html'].includes(url.origin+url.pathname)){
    event.respondWith((async()=>{
      const cached=await (await caches.open(nameTag)).match(base);
      const network=fetch(req,{cache:'no-cache'}).then(r=>r.ok?r:cached||r).catch(()=>cached||Response.error());
      return cached?Promise.race([network,new Promise(resolve=>setTimeout(()=>resolve(cached),1800))]):network;
    })());
  }else if(assets.includes(req.url)&&req.url!==base){
    event.respondWith(caches.open(nameTag).then(c=>c.match(req)).then(r=>r||fetch(req)));
  }
});
