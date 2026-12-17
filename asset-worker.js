// The build supplies a finite allowlist. Never intercept HTML, signalling or room data.
const prefix='triple-assets:'+self.registration.scope+':'
const version=prefix+BUILD_ID
const files=new Set(BUILD_FILES.map(path=>new URL(path,self.registration.scope).href))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys()
  await Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==version).map(k=>caches.delete(k)))
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET'||!files.has(req.url)||req.headers.has('range'))return
  const response=(async()=>{
    let cache
    try{
      cache=await caches.open(version)
      const hit=await cache.match(req)
      if(hit)return {result:hit}
    }catch{}
    const result=await fetch(req)
    const write=cache&&result.ok&&!result.redirected?cache.put(req,result.clone()).catch(()=>{}):null
    return {result,write}
  })()
  event.respondWith(response.then(r=>r.result))
  event.waitUntil(response.then(r=>r.write).catch(()=>{}))
})
