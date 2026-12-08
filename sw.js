const BASE=new URL(self.registration.scope);
const PREFIX='notee-pages:'+BASE.pathname+':';
const CACHE=PREFIX+'v124';
const SHELL=['./','style.css','app.js','storage.js','canvas-renderer.js','versions.js','icon.svg','manifest.webmanifest']
 .map(path=>new URL(path,BASE).href);

self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(PREFIX)&&key!==CACHE)
  .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==BASE.origin||!url.pathname.startsWith(BASE.pathname))return;
 if(request.mode!=='navigate'&&!SHELL.includes(url.href))return;
 event.respondWith(fetch(request).catch(()=>caches.open(CACHE).then(cache=>cache.match(request.mode==='navigate'?BASE.href:url.href))));
});