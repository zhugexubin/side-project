const cacheName='xianting-ddz-v1'
const assets=['garden.css','garden.svg','garden.js','preferences.js','strategy.js','games.html','xianting.mp3','games.js','calls.js','fiftyk.js','gouji.js','baohuang.js','rack.js','guandan.js','shengji.js','doudizhu.html','peerjs.min.js','doudizhu.webmanifest','ddz-180.png','ddz-192.png','ddz-512.png']
const urls=assets.map(path=>new URL(path,self.location.href).href)

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(urls)))
})
self.addEventListener('activate',event=>{
  event.waitUntil(self.clients.claim())
})

// Only the game and its installation assets belong in this cache.
self.addEventListener('fetch',event=>{
  const request=event.request
  const url=new URL(request.url)
  url.search=''
  url.hash=''
  if(request.method!=='GET' || !urls.includes(url.href)) return
  event.respondWith(loadAsset(request,url.href))
})

async function loadAsset(request,key){
  const cache=await caches.open(cacheName)
  try{
    const response=await fetch(request,{cache:'no-cache',signal:AbortSignal.timeout(4500)})
    if(response.ok && !response.redirected){
      await cache.put(key,response.clone()).catch(()=>{})
      return response
    }
    return await cache.match(key) || response
  }catch{
    return await cache.match(key) || Response.error()
  }
}
