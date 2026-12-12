/* Impression des reçus sur imprimante thermique 58 mm (32 caractères par ligne).
   Trois façons d'imprimer, au choix (réglage gardé sur l'appareil) :
   - "rawbt"   : envoie les commandes ESC/POS à l'application RawBT (Android), qui parle à l'imprimante
                 (Bluetooth classique, USB, imprimante intégrée selon le modèle). Marche sans internet.
   - "ble"     : Bluetooth direct depuis Chrome (Web Bluetooth). Chrome ne voit que les imprimantes
                 Bluetooth « basse consommation » (BLE) ; beaucoup d'imprimantes intégrées n'en sont pas.
   - "systeme" : impression Android ou PC (window.print), mise en page 58 mm. Sur Android il faut un
                 « service d'impression » pour l'imprimante intégrée.
   Utilisation : DMPrint.print(texteDuRecu) ; DMPrint.modeSelect() renvoie le menu de choix. */
(function(){
"use strict";
const KEY="dm-print-mode",W=32,LOGO_PX=160;
const MODES={rawbt:"Application RawBT (recommandé)",ble:"Bluetooth direct (Chrome)",systeme:"Impression Android ou PC"};
const getMode=()=>{try{const m=localStorage.getItem(KEY);return MODES[m]?m:"rawbt"}catch(e){return "rawbt"}};
const noLogo=()=>{try{return localStorage.getItem("dm-print-nologo")==="1"}catch(e){return false}};
const setMode=m=>{try{localStorage.setItem(KEY,m)}catch(e){}};
const say=m=>{if(typeof window.toast==="function")window.toast(m);else alert(m)};

/* L'imprimante ne connaît pas les accents : on écrit « Recu », « Paye »… plutôt que des signes illisibles. */
function ascii(s){
  return String(s).replace(/œ/g,"oe").replace(/Œ/g,"OE").replace(/æ/g,"ae")
    .normalize("NFD").replace(/[̀-ͯ]/g,"")
    .replace(/[    ]/g," ").replace(/[’‘]/g,"'").replace(/[«»“”]/g,'"').replace(/[–—]/g,"-")
    .replace(/[^\x20-\x7e\n]/g,"?");
}

/* ---------- logo en noir et blanc (commande GS v 0) ---------- */
let logoBytes=null,logoPromise=null;
function loadLogo(){
  if(logoBytes)return Promise.resolve(logoBytes);
  if(logoPromise)return logoPromise;
  logoPromise=new Promise(res=>{
    try{const c=localStorage.getItem("dm-print-logo");if(c){logoBytes=Uint8Array.from(atob(c),x=>x.charCodeAt(0));return res(logoBytes)}}catch(e){}
    const img=new Image();
    img.onload=()=>{
      try{
        const cv=document.createElement("canvas");cv.width=cv.height=LOGO_PX;
        const g=cv.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,LOGO_PX,LOGO_PX);g.drawImage(img,0,0,LOGO_PX,LOGO_PX);
        const d=g.getImageData(0,0,LOGO_PX,LOGO_PX).data,bw=LOGO_PX/8;
        const out=new Uint8Array(8+bw*LOGO_PX);out.set([0x1d,0x76,0x30,0,bw,0,LOGO_PX&255,LOGO_PX>>8]);
        for(let y=0;y<LOGO_PX;y++)for(let x=0;x<LOGO_PX;x++){
          const i=(y*LOGO_PX+x)*4,lum=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2];
          if(lum<170)out[8+y*bw+(x>>3)]|=0x80>>(x&7);
        }
        logoBytes=out;
        try{localStorage.setItem("dm-print-logo",btoa(String.fromCharCode.apply(null,out)))}catch(e){}
      }catch(e){logoBytes=new Uint8Array(0)}
      res(logoBytes);
    };
    img.onerror=()=>{logoBytes=new Uint8Array(0);res(logoBytes)};
    img.src="icons/mark.svg";
  });
  return logoPromise;
}

/* ---------- commandes ESC/POS ---------- */
function escpos(text,logo){
  const b=[];const push=(...a)=>{for(const x of a)b.push(x)};
  const str=s=>{for(const ch of ascii(s))b.push(ch.charCodeAt(0))};
  const lines=String(text).split("\n");
  push(0x1b,0x40);                                  // remise à zéro
  push(0x1b,0x61,1);                                // centré
  if(logo&&logo.length){for(const x of logo)b.push(x);push(0x0a)}
  lines.forEach((l,i)=>{
    if(i===0){push(0x1b,0x45,1,0x1d,0x21,0x01);str(l);push(0x0a,0x1d,0x21,0,0x1b,0x45,0);return} // nom en gras, double hauteur
    if(i===1){str(l);push(0x0a,0x1b,0x61,0);return}                                                 // puis aligné à gauche
    const big=/^(TOTAL|Reste d)/.test(l);
    if(big)push(0x1b,0x45,1);
    str(l.slice(0,W));push(0x0a);
    if(big)push(0x1b,0x45,0);
  });
  push(0x1b,0x64,4);                                // avance de 4 lignes pour arracher le papier
  return new Uint8Array(b);
}
function toB64(u8){let s="";for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s)}

/* ---------- 1. RawBT ---------- */
function rawbtUrl(bytes){
  const b64=toB64(bytes);
  return /Android/i.test(navigator.userAgent)?"intent:base64,"+b64+"#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;":"rawbt:base64,"+b64;
}
function viaRawBT(bytes){window.DMPrint.open(rawbtUrl(bytes));return true}

/* ---------- 2. Bluetooth direct (BLE) ---------- */
const BLE_SERVICES=[0x18f0,0xff00,0xffe0,0xfee7,0xae30,
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2","49535343-fe7d-4ae5-8fa9-9fafd205e455"];
let bleChar=null;
async function findWritable(server){
  for(const s of await server.getPrimaryServices())
    for(const c of await s.getCharacteristics())
      if(c.properties.write||c.properties.writeWithoutResponse)return c;
  return null;
}
async function viaBLE(bytes){
  if(!navigator.bluetooth){say("Ce navigateur ne permet pas le Bluetooth direct. Ouvrez la caisse dans Chrome, ou choisissez RawBT.");return false}
  try{
    if(!bleChar||!bleChar.service.device.gatt.connected){
      const dev=await navigator.bluetooth.requestDevice({acceptAllDevices:true,optionalServices:BLE_SERVICES});
      const server=await dev.gatt.connect();
      bleChar=await findWritable(server);
      if(!bleChar){say("Cette imprimante n'accepte pas l'impression directe. Choisissez RawBT.");return false}
    }
    const noResp=bleChar.properties.writeWithoutResponse&&bleChar.writeValueWithoutResponse;
    for(let i=0;i<bytes.length;i+=100){
      const part=bytes.slice(i,i+100);
      if(noResp){await bleChar.writeValueWithoutResponse(part);await new Promise(r=>setTimeout(r,20))}
      else await bleChar.writeValue(part);
    }
    say("Reçu envoyé à l'imprimante");return true;
  }catch(e){
    bleChar=null;
    if(e&&e.name==="NotFoundError")say("Aucune imprimante choisie. Si la liste était vide, choisissez RawBT dans « Imprimer avec ».");
    else say("Impression Bluetooth impossible ("+((e&&e.message)||e)+"). Essayez RawBT.");
    return false;
  }
}

/* ---------- 3. Impression Android ou PC ---------- */
function viaSysteme(text,withLogo){
  let st=document.getElementById("dmPrintCss");
  if(!st){st=document.createElement("style");st.id="dmPrintCss";st.textContent=
    "#dmPrintArea{display:none}"+
    "@media print{@page{size:58mm auto;margin:0}html,body{background:#fff!important;margin:0!important}"+
    "body>*:not(#dmPrintArea){display:none!important}"+
    "#dmPrintArea{display:block!important;width:48mm;margin:0 auto;padding:2mm 0 6mm;color:#000;font:9px/1.3 'Courier New',monospace}"+
    "#dmPrintArea img{display:block;width:22mm;height:22mm;margin:0 auto 1mm;filter:grayscale(1) contrast(3)}"+
    "#dmPrintArea pre{margin:0;padding:0;background:none;border:0;white-space:pre;overflow:visible;font:inherit;color:#000}#dmPrintArea .t{text-align:center;font-weight:700;font-size:12px}}";
    document.head.appendChild(st)}
  let a=document.getElementById("dmPrintArea");
  if(!a){a=document.createElement("div");a.id="dmPrintArea";document.body.appendChild(a)}
  const L=String(text).split("\n"),e=s=>s.replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
  a.innerHTML=(withLogo?'<img src="icons/mark.svg" alt="">':'')+'<div class="t">'+e(L[0]||"")+'</div><div style="text-align:center">'+e(L[1]||"")+'</div><pre>'+e(L.slice(2).join("\n"))+'</pre>';
  const go=()=>{try{window.print()}catch(err){say("L'impression n'est pas disponible ici. Choisissez RawBT.")}};
  const img=a.querySelector("img");if(!img||img.complete)setTimeout(go,50);else{img.onload=img.onerror=()=>setTimeout(go,50)}
  return true;
}

async function print(text,mode,opt){
  mode=mode||getMode();opt=opt||{};
  const withLogo=opt.logo!=null?opt.logo:!noLogo();
  if(mode==="systeme")return viaSysteme(text,withLogo);
  const bytes=escpos(text,withLogo?await loadLogo():null);
  if(mode==="ble")return viaBLE(bytes);
  return viaRawBT(bytes);
}
function modeSelect(id){
  const m=getMode();
  return '<label class="dm-pmode" style="display:flex;flex-direction:row;gap:8px;align-items:center;justify-content:flex-start;text-align:left;font-size:14px">Imprimer avec'+
    '<select id="'+(id||"printMode")+'" style="flex:1;min-width:0">'+
    Object.keys(MODES).map(k=>'<option value="'+k+'"'+(k===m?" selected":"")+'>'+MODES[k]+'</option>').join("")+'</select></label>';
}
document.addEventListener("change",e=>{if(e.target&&e.target.closest&&e.target.closest(".dm-pmode select"))setMode(e.target.value)});
// le logo est préparé à l'avance, pour que l'impression parte tout de suite après l'appui sur le bouton
if(document.readyState==="complete")loadLogo();else addEventListener("load",()=>loadLogo());

window.DMPrint={open:u=>{location.href=u},print,rawbtUrl,noLogo,modeSelect,getMode,setMode,escpos,ascii,loadLogo,MODES};
})();
