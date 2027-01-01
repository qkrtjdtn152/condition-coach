/* 온라인에서는 항상 최신 화면, 오프라인에서만 캐시 사용. */
var CACHE="cc-cache-v3";
var CORE=["/","/index.html","/pwa-notify.js","/manifest.json","/icon-512.png"];
self.addEventListener("install",function(e){e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(CORE);}).catch(function(){}));});
self.addEventListener("activate",function(e){e.waitUntil(caches.keys().then(function(keys){return Promise.all(keys.filter(function(k){return k!==CACHE;}).map(function(k){return caches.delete(k);}));}).then(function(){return self.clients.claim();}));});
self.addEventListener("message",function(e){if(e.data&&e.data.type==="SKIP_WAITING")self.skipWaiting();});
self.addEventListener("fetch",function(e){
 var req=e.request;
 if(req.method!=="GET")return;
 var url=new URL(req.url);
 if(url.origin!==self.location.origin)return;
 if(req.mode==="navigate"){
  e.respondWith(fetch(req).then(function(res){var copy=res.clone();caches.open(CACHE).then(function(c){c.put("/index.html",copy);});return res;}).catch(function(){return caches.match("/index.html");}));
  return;
 }
 e.respondWith(caches.match(req).then(function(cached){
  var network=fetch(req).then(function(res){if(res&&res.ok){var copy=res.clone();caches.open(CACHE).then(function(c){c.put(req,copy);});}return res;}).catch(function(){return cached;});
  return cached||network;
 }));
});
self.addEventListener("notificationclick",function(e){e.notification.close();e.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(function(list){for(var i=0;i<list.length;i++){if("focus" in list[i])return list[i].focus();}if(clients.openWindow)return clients.openWindow("/");}));});
