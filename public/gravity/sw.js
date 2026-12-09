const CACHE='tgg-gravity-shell-v1';
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.add(new URL('index.html',self.registration.scope)))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('tgg-gravity-shell-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||req.headers.has('Authorization'))return;
 const scope=new URL(self.registration.scope);
 const assets=new URL('../assets/',scope);
 if(!url.pathname.startsWith(scope.pathname)&&!url.pathname.startsWith(assets.pathname))return;
 if(req.mode!=='navigate'&&!['script','style','image','manifest','font'].includes(req.destination))return;
 event.respondWith((async()=>{const cache=await caches.open(CACHE);try{const response=await fetch(req);if(response.ok&&response.type==='basic')await cache.put(req,response.clone());return response;}catch(e){const hit=await cache.match(req);if(hit)return hit;if(req.mode==='navigate')return (await cache.match(new URL('index.html',scope)))||Response.error();return Response.error();}})());
});
