"""Assemble l'export de l'ancienne caisse (fichiers JSON par collection) en un seul fichier pour l'import."""
import json,os,sys
root=sys.argv[1];out={}
for c in sorted(os.listdir(root)):
    d=os.path.join(root,c)
    if not os.path.isdir(d) or c=="equipe":continue
    for f in sorted(os.listdir(d)):
        doc=json.load(open(os.path.join(d,f)))
        if c=="catalogue" and "items" in doc: doc={"rows":json.dumps(doc["items"],ensure_ascii=False)}
        out.setdefault(c,{})[f[:-5]]=doc
json.dump(out,open(sys.argv[2],"w"),ensure_ascii=False)
print({c:len(v) for c,v in out.items()})
