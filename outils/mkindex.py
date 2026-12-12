"""Construit pwa/index.html à partir de la caisse claude.ai (dn-services-caisse.html)."""
import sys,re
src=open(sys.argv[1]).read();out=sys.argv[2]
s=src
def R(a,b,cnt=1):
    global s
    n=s.count(a)
    if n!=cnt: sys.exit(f"count {n} for: {a[:90]}")
    s=s.replace(a,b)
# en-tête : document complet, manifeste, police locale
title_end=s.index("</title>")+len("</title>")
head_old=s[:s.index("<style>")]
R(head_old,'''<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Caisse Doudou Motors</title>
<meta name="theme-color" content="#1B3557">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icons/mark.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="icons/icon-192.png">
<link rel="stylesheet" href="fonts/barlow.css">
''')
R('<div id="modal" class="overlay" hidden><div class="dialog" id="dialog"></div></div>\n','''<div id="modal" class="overlay" hidden><div class="dialog" id="dialog"></div></div>
<script src="config.js"></script>
<script src="fb.js"></script>
''')
R('*{box-sizing:border-box}','''*{box-sizing:border-box}
#login{position:fixed;inset:0;z-index:100;background:var(--bg);display:flex;align-items:center;justify-content:center;padding:24px 16px;overflow:auto}
.lbox{width:min(380px,100%);display:flex;flex-direction:column;gap:12px;align-items:stretch;text-align:left}
.lbox img{align-self:center}
.lbox h1{font-family:var(--f-display);font-size:30px;margin:0;text-align:center}
.lerr{min-height:1.3em;margin:0;color:var(--bad);font-size:14px}
#netBar{position:sticky;top:0;z-index:20;background:var(--warn-bg);color:var(--warn);font-size:13px;font-weight:600;text-align:center;padding:6px 12px}
#netBar.off{background:#3A3F47;color:#fff}
#logout{all:unset;cursor:pointer;font-size:13px;opacity:.8;text-decoration:underline}''')
assert s.rstrip().endswith("</script>")
s=s.rstrip()+"\n<script>if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}))</script>\n</body>\n</html>\n"
R('</style>\n\n<aside id="side"','</style>\n</head>\n<body>\n<aside id="side"')
# catalogue : Firestore refuse les tableaux imbriqués, les lignes sont gardées en texte JSON (champ rows)
R('for(const r of (d.data().items||[]))rows.push(r)','for(const r of catRows(d.data()))rows.push(r)',2)
R('function toItems(rows){','function catRows(x){return x.items||(x.rows?JSON.parse(x.rows):[])}\nfunction toItems(rows){')
# base neuve : catalogue vide accepté (sinon l'écran attend 20 s), pour pouvoir importer
R('    if(rows.length){applyRows(rows,v);return}','    if(rows.length){applyRows(rows,v);return}\n    if(docs.every(d=>!d.exists)){S.catBase=[];rebuildCat();S.ready.cat=true;scheduleRender();return}')
R("""'<div class="empty">Le catalogue est vide.</div>';return}""","""'<div class="empty">Le catalogue est vide.</div>';if(!(S.owner&&S.tab==="equipe"))return}""")
# photos : stockées dans la base, chargées à la demande
R('if(a.photo)return `<img class="thumb${lg?" lg":""}" src="/_blob/${esc(a.photo)}"','if(a.photo&&photoSrc(a.photo))return `<img class="thumb${lg?" lg":""}" src="${photoSrc(a.photo)}"')
R('async function takePhoto(k,file){','''const PH={},phBusy={};
function photoSrc(id){if(PH[id])return PH[id];if(!phBusy[id]&&S.db){phBusy[id]=1;S.db.doc("photos/"+id).get().then(d=>{if(d.exists){PH[id]=d.data().d;scheduleRender()}}).catch(()=>{})}return ""}
async function takePhoto(k,file){''')
R('const m=900,r=Math.min(1,m/Math.max(bmp.width,bmp.height));','const m=480,r=Math.min(1,m/Math.max(bmp.width,bmp.height));')
R('c.toBlob(res,"image/jpeg",.82)','c.toBlob(res,"image/jpeg",.62)')
# rôles et fiche : fusion, pour ne pas écraser le patron ni le nom
R('S.db.doc("meta/roles").set({admins:[...cur]})','S.db.doc("meta/roles").update({admins:[...cur]})')
R('S.db.doc("equipe/"+S.me).set({vu:today()})','S.db.doc("equipe/"+S.me).update({vu:today()})')
# messages hérités de claude.ai
R("Ouvrez cette page depuis claude.ai pour accéder aux données du magasin.","La connexion au serveur n\\'a pas pu démarrer. Rechargez la page.")
R("La base de données n\\'est pas disponible pour vous. Connectez-vous à claude.ai et demandez au gérant de vous donner accès à la caisse.","La base de données n\\'est pas disponible. Rechargez la page.")
# Excel : bibliothèque servie avec l'application (marche hors ligne)
R('sc.src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"','sc.src="vendor/xlsx.full.min.js"')
# état du réseau : ventes en attente d'envoi
R('function setNet(){const n=$("#uNet");const on=navigator.onLine!==false;n.classList.toggle("off",!on);n.lastElementChild.textContent=on?"En ligne":"Hors ligne · les ventes ne s\'enregistrent pas"}',
'''function setNet(){const n=$("#uNet");const on=navigator.onLine!==false,p=window.dmPending?window.dmPending():0;n.classList.toggle("off",!on);
  n.lastElementChild.textContent=on?(p?`En ligne · envoi de ${p} enregistrement${p>1?"s":""}`:"En ligne · tout est envoyé"):(p?`Hors ligne · ${p} enregistrement${p>1?"s":""} en attente, envoi au retour du réseau`:"Hors ligne · les ventes restent sur l'appareil");
  const nb=$("#netBar");if(nb){nb.hidden=on&&!p;nb.textContent=n.lastElementChild.textContent;nb.classList.toggle("off",!on)}}
addEventListener("dm-pending",()=>setNet());
addEventListener("dm-write-error",e=>toast(e.detail==="permission-denied"?"Le serveur a refusé un enregistrement (droits insuffisants).":"Un enregistrement a échoué. Vérifiez la connexion."));''')
# déconnexion dans la barre latérale
R('<main class="wrap" id="main">','<div id="netBar" role="status" hidden></div>\n<main class="wrap" id="main">')
R('<div class="sfoot"><span id="uDate"></span>','<div class="sfoot"><span id="uDate"></span><button id="logout" type="button">Se déconnecter</button>')
R('if(b.id==="clearCart"){S.cart=[];render();return}','''if(b.id==="clearCart"){S.cart=[];render();return}
  if(b.id==="logout"){const p=window.dmPending?window.dmPending():0;if(p&&!confirm(p+" enregistrement(s) ne sont pas encore envoyés. Se déconnecter les ferait perdre. Continuer ?"))return;window.dmAuth.signOut();return}
  if(b.id==="addMembre"){addMembre();return}
  if(d.rmmembre){rmMembre(d.rmmembre);return}
  if(b.id==="doImportAll"){$("#impAll").click();return}''')
# onglet Équipe : comptes et autorisations
eq_start=s.index('<section class="panel stack"><h2>Ajouter un vendeur</h2>')
eq_end=s.index('<section class="panel stack"><h2>Personnes qui utilisent la caisse</h2>')
s=s[:eq_start]+'''<section class="panel stack"><h2>Ajouter un vendeur</h2>
   <ol class="steps">
    <li>Dans la console Firebase, menu Authentication > Utilisateurs, créez son compte avec son adresse e-mail et un mot de passe.</li>
    <li>${S.owner?"Ajoutez ci-dessous la même adresse e-mail.":"Le patron ajoute ensuite son adresse dans cet onglet."}</li>
    <li>Le vendeur ouvre l'adresse de la caisse sur son téléphone, se connecte, puis choisit « Ajouter à l'écran d'accueil ».</li>
   </ol>
   ${S.owner?`<div class="row"><label style="flex:1">Adresse e-mail du vendeur<input type="email" id="mEmail" placeholder="vendeur@gmail.com" autocomplete="off"></label><button class="btn primary" id="addMembre" style="align-self:flex-end">Autoriser</button></div>`:""}
   <h3>Adresses autorisées</h3>
   ${(S.membres||[]).length?`<div class="tbl"><table><tbody>${S.membres.map(m=>`<tr><td>${esc(m)}</td><td>${S.owner?`<button class="btn small danger" data-rmmembre="${esc(m)}">Retirer</button>`:""}</td></tr>`).join("")}</tbody></table></div>`:'<p class="note">Aucun vendeur autorisé pour le moment.</p>'}
   <p class="note">Retirer une adresse coupe l'accès dès la prochaine synchronisation. Pour un téléphone perdu, désactivez aussi le compte dans Firebase. Les ventes passées restent enregistrées.</p>
   ${S.owner?`<h3>Reprendre les données de l'ancienne caisse</h3><p class="note">Choisissez le fichier d'export préparé par Claude. Les documents existants sont remplacés par ceux du fichier.</p><div class="row"><button class="btn" id="doImportAll">Importer un export</button><input type="file" id="impAll" accept=".json" hidden></div>`:""}
  </section>
  '''+s[eq_end:]
R("Un vendeur voit seulement la vente et ses ventes du jour, même s'il est invité comme Éditeur. Un administrateur voit tout, comme vous ; il doit être invité comme Éditeur pour pouvoir modifier les articles et les arrivages.",
  "Un vendeur voit la vente, le stock en rayon et ses ventes du jour : le serveur ne lui envoie jamais les coûts ni les bénéfices. Un administrateur voit tout, comme vous. Après un changement de rôle, la personne doit rouvrir la caisse.")
R('"Ajouter un vendeur":"Un vendeur s\'invite par le menu Partager de claude.ai. Il apparaît ici après sa première visite.",',
  '"Ajouter un vendeur":"Deux étapes : créer son compte dans Firebase, puis autoriser son adresse ici.",')
# liste des adresses autorisées, lue avec les rôles
R('S.admins=(d.exists&&d.data().admins)||[];','S.admins=(d.exists&&d.data().admins)||[];S.membres=(d.exists&&d.data().membres)||[];')
R('/* ---------- événements ---------- */','''async function addMembre(){const i=$("#mEmail");const em=(i&&i.value||"").trim().toLowerCase();
  if(!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(em)){toast("Adresse e-mail invalide");return}
  const cur=new Set(S.membres||[]);if(cur.has(em)){toast("Adresse déjà autorisée");return}cur.add(em);
  await S.db.doc("meta/roles").update({membres:[...cur]});toast("Adresse autorisée")}
async function rmMembre(em){if(!confirm("Retirer l'accès de "+em+" ?"))return;const cur=(S.membres||[]).filter(x=>x!==em);await S.db.doc("meta/roles").update({membres:cur});toast("Accès retiré")}
/* Import de l'export de l'ancienne caisse : { collection: { id: document } } */
async function importAll(file){
  let data;try{data=JSON.parse(await file.text())}catch(e){toast("Fichier illisible");return}
  const skip=new Set(["equipe"]);let n=0;const cols=Object.keys(data).filter(c=>!skip.has(c));
  if(!confirm("Importer "+cols.map(c=>c+" ("+Object.keys(data[c]).length+")").join(", ")+" ?"))return;
  for(const c of cols)for(const [id,d] of Object.entries(data[c])){
    if(c==="meta"&&id==="roles")continue;
    // les identifiants de personnes de claude.ai (u_…) n'existent pas ici : on les rattache au patron qui importe
    for(const f of ["vendeur","par"])if(typeof d[f]==="string"&&d[f].startsWith("u_")){d[f+"Ancien"]=d[f];d[f]=S.me}
    await S.db.doc(c+"/"+id).set(d);n++;if(n%50===0)toast(n+" documents importés…")}
  try{localStorage.removeItem("dn-catalogue")}catch(e){}
  toast(n+" documents importés. Rechargement…");setTimeout(()=>location.reload(),2500)}
document.addEventListener("change",e=>{if(e.target.id==="impAll"&&e.target.files[0])importAll(e.target.files[0])});
/* ---------- événements ---------- */''')
# grille de prix : dans cette version elle arrive par « Importer un export », pas par un fichier de l'artifact
R('  if(S.owner)await applyGrille();\n','')
# impression du reçu sur l'imprimante thermique (print.js)
R('<script src="fb.js"></script>\n','<script src="fb.js"></script>\n<script src="print.js"></script>\n')
R('<button class="btn primary" id="copyR">Copier pour WhatsApp</button>','<button class="btn primary" id="printR">Imprimer</button><button class="btn" id="copyR">Copier pour WhatsApp</button>')
R("""  <p class="note">Le texte copié se colle dans WhatsApp ou dans l'application de votre imprimante de reçus.</p>`);""",
  """  <div style="margin-top:10px">${DMPrint.modeSelect()}</div>
  <p class="note">Si rien ne sort : <a href="imprimante.html">tester l'imprimante</a>.</p>`);
  $("#printR").onclick=()=>DMPrint.print(t);""")
open(out,'w').write(s)
print("ok",len(s))
