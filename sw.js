// Service worker do Roteirizador: deixa o app abrir sem internet.
// Arquivos do próprio app: rede primeiro (pega atualização), cache como reserva.
// Biblioteca de planilhas (CDN): cache primeiro.
const VC='roteirizador-v28', LIB='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(VC).then(c=>Promise.allSettled([c.add('./'),c.add('manifest.webmanifest'),c.add(LIB),c.add('fila.js')])).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VC).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
const guardar=(r,res)=>{ if(res&&(res.ok||res.type==='opaque')){const cp=res.clone(); caches.open(VC).then(c=>c.put(r,cp));} return res; };
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET') return;
  const u=new URL(r.url);
  if(u.origin===location.origin){
    e.respondWith(fetch(r).then(res=>guardar(r,res)).catch(async()=>
      (await caches.match(r,{ignoreSearch:true}))||(await caches.match('./'))||Response.error()));
  }else if(u.href===LIB){
    e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>guardar(r,res))));
  }
});
