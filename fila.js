// Integração com o app da Fila (mesmo projeto Firebase).
// Envia automaticamente os NA encaixados para a Fila. O endereço da Fila vem de config.json (filaUrl).
(()=>{
// ativação do aparelho: abrir uma vez o link .../#k=CÓDIGO
const h=/[#&]k=([^&]+)/.exec(location.hash);
if(h){try{localStorage.setItem('filaChave',decodeURIComponent(h[1]))}catch(e){}history.replaceState(history.state,'',location.pathname+location.search)}
const chave=()=>{try{return localStorage.getItem('filaChave')||''}catch(e){return''}};
const norm=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const rcod=c=>{const m=String(c).trim().toUpperCase().match(/^(CX|MX)\s*-?\s*0*(\d+)$/);return m?m[1]+m[2]:String(c).trim().toUpperCase()};
const diaDe=ms=>new Date(ms).toLocaleDateString('sv-SE');
let db,auth,subs=[],AV=null,dSub='',msg='',espera=0,ligando=false;

const bar=document.createElement('div');bar.style.cssText='padding:6px 16px;font-size:13px';
document.querySelector('header').after(bar);
const put=(el,h)=>{if(el._h!==h){el._h=h;el.innerHTML=h}};
const js=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();no(new Error(src))};document.head.append(s)});
async function ligar(){
  if(db||ligando)return;ligando=true;
  try{
    const c=await(await fetch('config.json?_t='+Date.now(),{cache:'no-store'})).json();
    if(!c.filaUrl)return;
    await js(new URL('config.js',new URL(c.filaUrl,location.href)).href);
    const g='https://www.gstatic.com/firebasejs/10.12.2/firebase-';
    for(const m of ['app','firestore','auth'])await js(g+m+'-compat.js');
    if(!firebase.apps.length)firebase.initializeApp(window.FIREBASE_CONFIG);
    if(window.APPCHECK_SITE_KEY){await js(g+'app-check-compat.js');firebase.appCheck().activate(new firebase.appCheck.ReCaptchaEnterpriseProvider(window.APPCHECK_SITE_KEY),true)}
    db=firebase.firestore();auth=firebase.auth();auth.onAuthStateChanged(assinar);
  }catch(e){put(bar,'Fila indisponível (sem internet ou filaUrl incorreto).')}
  finally{ligando=false}
}
let pronto=false,vez=0;
const aviso=t=>{msg=t;put(bar,t);bar.hidden=false};
async function assinar(){
  const v=++vez;subs.forEach(f=>f());subs=[];AV=null;pronto=false;msg='';bar.hidden=true;
  const u=auth.currentUser,anon=!u||u.isAnonymous;
  if(anon){   // sem login: usa sessão anônima + código de ativação
    if(!chave())return aviso('NAs não estão sendo enviadas: abra o link de ativação neste aparelho.');
    try{
      if(!u){await auth.signInAnonymously();return}   // volta aqui pelo onAuthStateChanged
      await db.collection('rotAcesso').doc(u.uid).set({chave:chave()});
    }catch(e){return aviso(e.code==='permission-denied'?'Código de ativação recusado. Peça o link atual.':'Sem conexão com a Fila. Reabra o app quando houver internet.')}
    if(v!==vez)return;
  }
  pronto=true;
  dSub=diaDe(Date.now());
  const erro=e=>{msg='Sem acesso aos dados da Fila ('+(e.code||e.message)+').'};
  const ouvir=(q,fn)=>subs.push(q.onSnapshot(s=>fn(s.docs.map(d=>({id:d.id,...d.data()}))),erro));
  const q=db.collection('altoValor').where('dia','==',dSub);
  ouvir(anon?q.where('na','==',true):q,l=>AV=Object.fromEntries(l.map(x=>[x.id,x])));
}

// NA encaixado -> altoValor (na:true); "desfazer" remove, se ainda não foi entregue
function enviar(){
  if(!AV||!dia||Date.now()<espera)return;
  const K='filaNA';let m;try{m=JSON.parse(localStorage.getItem(K))}catch(e){}
  if(!m||m.d!==dSub)m={d:dSub,s:{}};
  const grava=()=>{try{localStorage.setItem(K,JSON.stringify(m))}catch(e){}};
  const falha=id=>e=>{delete m.s[id];grava();espera=Date.now()+30000;msg='NA não enviado à Fila ('+(e.code||e.message)+').'};
  const quer={};for(const c in dia.naf)quer[dSub+'_'+norm(c)]={c,r:rcod(dia.naf[c])};
  let mudou=false;
  for(const id in quer){const {c,r}=quer[id],x=AV[id];if(m.s[id]===r)continue;
    const ref=db.collection('altoValor').doc(id);m.s[id]=r;mudou=true;
    if(!x)ref.set({tbr:c,rota:r,dia:dSub,criado:Date.now(),resp:'',por:'Roteirizador',na:true}).catch(falha(id));
    else if(x.na&&!x.entregue&&x.rota!==r)ref.update({rota:r}).catch(falha(id));
  }
  for(const id in m.s)if(!quer[id]){const x=AV[id];delete m.s[id];mudou=true;
    if(x&&x.por==='Roteirizador'&&!x.entregue)db.collection('altoValor').doc(id).delete().catch(e=>msg='Não removi o NA da Fila ('+e.code+').');}
  if(mudou)grava();
}

setInterval(()=>{
  if(!pronto)return;
  if(dSub!==diaDe(Date.now()))return assinar();
  enviar();
  put(bar,msg);bar.hidden=!msg;
},1000);
addEventListener('online',()=>{if(!db)ligar();else if(!pronto)assinar()});ligar();
})();
