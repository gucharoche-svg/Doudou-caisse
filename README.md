# Caisse Doudou Motors

Application de caisse (ventes, stock, crédit) de Doudou Motors Services. Elle s'installe sur l'écran d'accueil et fonctionne sans internet. Les données sont dans Firebase.

- Les fichiers à la racine forment l'application publiée par GitHub Pages.
- `config.js` contient la configuration Firebase du projet. Elle n'est pas secrète : la sécurité vient des règles du serveur.
- `outils/` contient de quoi reconstruire l'application et les règles de sécurité :
  - `src/fb.js` : couche Firebase ;
  - `mkindex.py` : génère index.html à partir de la caisse d'origine ;
  - `firestore.rules.tpl` : modèle des règles de sécurité.

Reconstruire (depuis `outils/`) :

```
npm i firebase@12.19.0 esbuild@0.25.10
CAISSE=chemin/dn-services-caisse.html PATRONS=adresse1,adresse2 ./build.sh
```

Le fichier `firestore.rules` produit contient les adresses des patrons. Il se colle dans la console Firebase et ne doit pas être publié ici.
