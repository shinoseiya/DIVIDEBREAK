const prefix='divide-break-';
const cacheName=prefix+'v6';
const files=['./','./index.html','./css/style.css?v=4','./manifest.webmanifest',
  './js/main.js?v=6','./js/game.js','./js/config.js','./js/field.js','./js/question-generator.js',
  './integration/nakama-sdk.js','./integration/adapter.js?v=6','./integration/game.json',
  './js/learning-record.js','./js/audio.js','./assets/icons/icon-192.png','./assets/icons/icon-512.png'];
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    await cache.addAll(files.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const names=await caches.keys();
    await Promise.all(names.filter(name=>name.startsWith(prefix)&&name!==cacheName).map(name=>caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope)) return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    const match=await cache.match(req);
    if(match) return match;
    try {return await fetch(req);}
    catch(error) {
      if(req.mode==='navigate') return await cache.match('./index.html')??Response.error();
      throw error;
    }
  })());
});
