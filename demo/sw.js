// Cache only interface assets. Exclude private files, media and external requests.
const prefix='streamforge-'+self.registration.scope+'-';
const cacheKey=prefix+'studio-5';
const shell=['./','player.css','studio.css','player.js','local.js','mix.js','inter.woff2','inter-ext.woff2','panels.js','studio.js','timeline.js','sunset/strip.jpg','hls/strip.jpg','language.js','metrics.js',
 'convert.js','hls.min.js','app.webmanifest','icon.svg','icon-192.png','icon-512.png','poster.jpg','sunset.jpg'];
const allowed=new Set(shell.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(cacheKey).then(cache=>cache.addAll(shell)));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys
  .filter(key=>key.startsWith(prefix)&&key!==cacheKey).map(key=>caches.delete(key))))
  .then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 const url=new URL(request.url);
 url.search='';
 if(request.mode==='navigate' && url.href===self.registration.scope+'index.html')url.href=self.registration.scope;
 if(request.method!=='GET'||!allowed.has(url.href))return;
 event.respondWith((async()=>{
  const cache=await caches.open(cacheKey);
  try{
   const response=await fetch(request);
   if(response.ok && !response.redirected)await cache.put(url.href,response.clone()).catch(()=>{});
   if(response.status<500)return response;
  }catch{}
  return await cache.match(url.href)||Response.error();
 })());
});
