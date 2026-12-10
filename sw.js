const BASE=new URL(self.registration.scope);
const PREFIX='notee-pages:'+BASE.pathname+':';
const CACHE=PREFIX+'v158';
const SHELL=["./","index.html","style.css","app.js","app.js?v=v158","ui.bundle.js","storage.js","canvas-renderer.js","canvas-geometry.js","scene-index.js","canvas-input.js","photo-pixels.js","photo-editor.js","versions.js","backup.js","icon.svg","manifest.webmanifest","release.json"]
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
 event.respondWith(fetch(request,request.mode==='navigate'?{cache:'no-cache'}:undefined).catch(()=>caches.open(CACHE).then(cache=>cache.match(request.mode==='navigate'?BASE.href:url.href))));
});