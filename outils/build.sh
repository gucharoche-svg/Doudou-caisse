#!/bin/sh
# Construit le dossier ../ : page, couche Firebase, service worker.
set -e
cd "$(dirname "$0")"
python3 mkindex.py ${CAISSE:?Indiquez le fichier de la caisse : CAISSE=chemin/dn-services-caisse.html} ../index.html
npx esbuild src/fb.js --bundle --minify --format=iife --target=es2019 --outfile=../fb.js --log-level=warning
V=$(cat ../index.html ../fb.js ../config.js ../print.js ../imprimante.html | sha1sum | cut -c1-10)
sed "s/__VERSION__/dm-$V/" sw.tpl.js > ../sw.js
# adresses des patrons, séparées par des virgules (elles restent dans les règles du serveur, pas dans le code publié)
P=$(echo "${PATRONS:?Indiquez les adresses des patrons : PATRONS=adresse1,adresse2}" | sed "s/[^,][^,]*/'&'/g; s/,/, /g")
sed "s/__PATRONS__/$P/" firestore.rules.tpl > firestore.rules
ls -la ../fb.js ../index.html
python3 -c "
import re;s=open('../index.html').read();m=re.findall(r'<script>(.*?)</script>',s,re.S);open('/tmp/dm-chk.js','w').write(max(m,key=len))" && node --check /tmp/dm-chk.js && echo "syntaxe OK"
