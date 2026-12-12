/* Garde l'application sur l'appareil pour qu'elle s'ouvre sans réseau.
   Les données passent par Firebase, qui a son propre cache : ce fichier ne s'occupe que des fichiers de l'application. */
const VERSION="dm-4f714cc162";
const FILES=["./","index.html","fb.js","config.js","manifest.webmanifest","fonts/barlow.css",
  "fonts/barlow-condensed-latin-600-normal.woff2","fonts/barlow-condensed-latin-700-normal.woff2",
  "print.js","imprimante.html","icons/mark.svg","icons/badge.svg","icons/icon-192.png","icons/icon-512.png","vendor/xlsx.full.min.js"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=="GET"||u.origin!==location.origin)return;
  // page : réseau d'abord (pour recevoir les mises à jour), sinon la copie gardée
  if(e.request.mode==="navigate"){e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(VERSION).then(x=>x.put("index.html",c));return r}).catch(()=>caches.match("index.html")));return}
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)));
});
