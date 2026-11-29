/* Couche Firebase de la caisse Doudou Motors.
   Elle présente à l'application la même interface que la version claude.ai
   (window.claude.use("db" | "user" | "assets" | "downloads")), pour que le code des écrans reste identique.
   Les écritures sont enregistrées tout de suite sur l'appareil et partent au serveur dès que le réseau le permet. */
import {initializeApp} from "firebase/app";
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,signOut,sendPasswordResetEmail,connectAuthEmulator} from "firebase/auth";
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,connectFirestoreEmulator,
  doc,collection,getDoc,getDocFromCache,getDocs,setDoc,deleteDoc,onSnapshot} from "firebase/firestore";

const CFG=window.DM_CONFIG||{};
const EMU=new URLSearchParams(location.search).has("emu")||CFG.emulator;
const app=initializeApp(EMU?{apiKey:"demo",authDomain:"demo-doudou.firebaseapp.com",projectId:"demo-doudou",appId:"demo"}:CFG.firebase);
const auth=getAuth(app);
const fs=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})});
if(EMU){connectAuthEmulator(auth,"http://127.0.0.1:9099",{disableWarnings:true});connectFirestoreEmulator(fs,"127.0.0.1",8080)}

/* ---------- écritures en attente ---------- */
let pending=0;
function track(p){pending++;emit();p.then(()=>{pending--;emit()},e=>{pending--;emit();console.warn("écriture refusée",e&&e.code);
  window.dispatchEvent(new CustomEvent("dm-write-error",{detail:e&&e.code||"inconnu"}))});}
function emit(){window.dispatchEvent(new CustomEvent("dm-pending",{detail:pending}))}
window.dmPending=()=>pending;

/* ---------- base de données (même forme que la version claude.ai) ---------- */
const ref=p=>doc(fs,...p.split("/"));
const snapDoc=s=>({id:s.id,exists:s.exists(),data:()=>s.data()});
const snapCol=s=>({docs:s.docs.map(snapDoc),size:s.size,empty:s.empty});
function docApi(p){const r=ref(p);return {
  get:async()=>{try{return snapDoc(await getDoc(r))}catch(e){return snapDoc(await getDocFromCache(r))}},
  // set remplace le document, update fusionne ; les deux rendent la main dès l'enregistrement local
  set:async d=>{track(setDoc(r,d))},
  update:async d=>{track(setDoc(r,d,{merge:true}))},
  delete:async()=>{track(deleteDoc(r))},
  onSnapshot:(n,err)=>onSnapshot(r,s=>n(snapDoc(s)),e=>err&&err(e))}}
const db={doc:docApi,
  collection:c=>({get:async()=>snapCol(await getDocs(collection(fs,c))),
    onSnapshot:(n,err)=>onSnapshot(collection(fs,c),s=>n(snapCol(s)),e=>err&&err(e)),
    doc:id=>docApi(c+"/"+id)})};

/* ---------- rôles ---------- */
let roles=null,me=null;
async function loadRoles(){const s=await db.doc("meta/roles").get();roles=s.exists?s.data():null;return roles}
let patron=false;
const isOwner=()=>patron;
const isAdmin=()=>isOwner()||!!(roles&&me&&(roles.admins||[]).includes(me.uid));
function nameOf(u){const n=(u.displayName||u.email||"").split("@")[0].replace(/[._-]+/g," ");return n.replace(/\b\w/g,c=>c.toUpperCase())}
const user={id:async()=>me.uid,isOwner:async()=>isOwner(),canEdit:async()=>isAdmin(),can:async()=>true,
  me:async()=>({id:me.uid,name:(window.dmMyName||nameOf(me))}),
  profiles:async ids=>{const o={};await Promise.all(ids.map(async id=>{try{const s=await db.doc("equipe/"+id).get();o[id]={name:s.exists&&s.data().nom||""}}catch(e){o[id]={name:""}}}));return o},
  email:()=>me&&me.email,signOut:()=>signOut(auth).then(()=>location.reload())};

/* ---------- photos : petites images gardées dans la base (pas de stockage de fichiers payant) ---------- */
const assets={upload:async blob=>{const d=await new Promise((res,rej)=>{const f=new FileReader();f.onload=()=>res(f.result);f.onerror=rej;f.readAsDataURL(blob)});
    if(d.length>700000)throw Object.assign(new Error("trop grande"),{code:"photo_trop_grande"});
    const id="ph-"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);await db.doc("photos/"+id).set({d,at:new Date().toISOString()});return {id,url:d}},
  delete:async id=>db.doc("photos/"+id).delete()};

/* ---------- téléchargement de fichiers ---------- */
const downloads={save:async({filename,data})=>{const b=data instanceof Blob?data:new Blob([data]);const u=URL.createObjectURL(b);const a=document.createElement("a");a.href=u;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);return "saved"}};

/* ---------- connexion ---------- */
const MSG={"auth/invalid-credential":"Adresse ou mot de passe incorrect.","auth/wrong-password":"Adresse ou mot de passe incorrect.","auth/user-not-found":"Adresse ou mot de passe incorrect.",
  "auth/invalid-email":"Adresse e-mail invalide.","auth/too-many-requests":"Trop d'essais. Attendez quelques minutes.","auth/network-request-failed":"Pas de réseau. La première connexion demande internet.","auth/user-disabled":"Ce compte a été désactivé par le gérant."};
function loginScreen(err){
  let o=document.getElementById("login");
  if(!o){o=document.createElement("div");o.id="login";document.body.appendChild(o)}
  o.innerHTML=`<form class="lbox" novalidate>
    <img src="icons/badge.svg" alt="Doudou Motors Services" width="132" height="132">
    <h1>Caisse</h1>
    <label>Adresse e-mail<input type="email" id="lEmail" autocomplete="username" required></label>
    <label>Mot de passe<input type="password" id="lPass" autocomplete="current-password" required></label>
    <p class="lerr" role="alert">${err||""}</p>
    <button class="btn primary" type="submit" id="lGo">Se connecter</button>
    <button class="btn" type="button" id="lReset">Mot de passe oublié</button>
    <p class="note">Les comptes sont créés par le gérant. Une fois connecté, la caisse marche aussi sans internet.</p></form>`;
  const f=o.querySelector("form"),e=o.querySelector(".lerr");
  f.onsubmit=async ev=>{ev.preventDefault();const em=f.lEmail.value.trim(),pw=f.lPass.value;if(!em||!pw){e.textContent="Saisissez l'adresse et le mot de passe.";return}
    o.querySelector("#lGo").disabled=true;e.textContent="Connexion…";
    try{await signInWithEmailAndPassword(auth,em,pw)}catch(x){e.textContent=MSG[x.code]||("Connexion impossible ("+x.code+").");o.querySelector("#lGo").disabled=false}};
  o.querySelector("#lReset").onclick=async()=>{const em=f.lEmail.value.trim();if(!em){e.textContent="Saisissez d'abord votre adresse e-mail.";return}
    try{await sendPasswordResetEmail(auth,em);e.textContent="Un e-mail de réinitialisation a été envoyé (si ce compte existe)."}catch(x){e.textContent=MSG[x.code]||"Envoi impossible."}};
}
function refused(){const o=document.getElementById("login")||document.body.appendChild(Object.assign(document.createElement("div"),{id:"login"}));
  o.innerHTML=`<div class="lbox"><img src="icons/badge.svg" alt="" width="96" height="96"><h1>Accès non autorisé</h1>
  <p>Le compte ${me.email} n'est pas encore autorisé à utiliser la caisse. Demandez au gérant de l'ajouter dans l'onglet Équipe.</p>
  <button class="btn" id="lOut">Changer de compte</button></div>`;o.querySelector("#lOut").onclick=()=>signOut(auth).then(()=>location.reload())}

const ready=new Promise(resolve=>{
  let done=false;
  onAuthStateChanged(auth,async u=>{
    if(!u){if(done)location.reload();else loginScreen();return}
    if(done)return;me=u;
    try{await loadRoles()}catch(e){}
    const em=(u.email||"").toLowerCase();
    // Premier lancement : le compte du patron (adresse fixée dans les règles du serveur) crée la liste des rôles.
    // L'écriture attend la réponse du serveur, pour qu'un autre compte ne se croie pas patron.
    // Patron ou non : seul un patron peut lire meta/patron (liste des adresses dans les règles du serveur).
    // Hors ligne, on reprend la dernière réponse connue sur cet appareil.
    const PK="dm-patron-"+u.uid;
    try{await getDoc(ref("meta/patron"));patron=true}catch(e){patron=e&&e.code==="permission-denied"?false:localStorage.getItem(PK)==="1"}
    try{localStorage.setItem(PK,patron?"1":"0")}catch(e){}
    if(!roles&&patron){const r={owner:u.uid,admins:[],membres:[]};try{await setDoc(ref("meta/roles"),r);roles=r}catch(e){roles=null}}
    const ok=isAdmin()||(roles&&(roles.membres||[]).includes(em));
    if(!ok){refused();return}
    done=true;const l=document.getElementById("login");if(l)l.remove();
    // fiche de la personne : nom affiché aux autres et adresse, lisibles par le gérant
    let nom=nameOf(u);try{const s=await db.doc("equipe/"+u.uid).get();if(s.exists&&s.data().nom)nom=s.data().nom}catch(e){}
    window.dmMyName=nom;track(setDoc(ref("equipe/"+u.uid),{nom,email:em},{merge:true}));
    resolve();
  });
});

window.claude={use:async n=>{await ready;
  if(n==="db")return db;if(n==="user")return user;if(n==="downloads")return downloads;
  if(n==="assets")return isAdmin()?assets:null;return null}};
window.dmAuth={signOut:user.signOut,email:()=>me&&me.email};
