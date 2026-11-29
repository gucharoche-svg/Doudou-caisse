rules_version = '2';
// Règles de sécurité de la caisse Doudou Motors.
// Un vendeur lit le catalogue, le stock et les ventes, mais jamais les coûts, marges, arrivages, dépenses ni clôtures.
service cloud.firestore {
  match /databases/{db}/documents {
    function signed() { return request.auth != null; }
    function rolesPath() { return /databases/$(db)/documents/meta/roles; }
    function hasRoles() { return exists(rolesPath()); }
    function roles() { return get(rolesPath()).data; }
    function email() { return request.auth.token.email.lower(); }
    // Patrons : les adresses listées ici ont tous les droits, y compris nommer les administrateurs
    function owner() { return signed() && email() in [__PATRONS__]; }
    function admin() { return owner() || (signed() && hasRoles() && request.auth.uid in roles().admins); }
    function member() { return admin() || (signed() && hasRoles() && email() in roles().membres); }

    // Rôles : créés une seule fois par le patron, modifiés ensuite par lui seul
    match /meta/roles {
      allow read: if signed();
      allow create: if owner() && !hasRoles();
      allow update: if owner();
      allow delete: if false;
    }
    // Lisible seulement par un patron : l'application s'en sert pour savoir si la personne est patron
    match /meta/patron { allow read: if owner(); allow write: if false; }
    match /meta/{id} { allow read: if member() && id != 'patron'; allow write: if admin() && id != 'patron' && id != 'roles'; }

    // Données de référence : lues par tous, modifiées par les administrateurs
    match /catalogue/{id} { allow read: if member(); allow write: if admin(); }
    match /nouveaux/{id} { allow read: if member(); allow write: if admin(); }
    match /prix/{id} { allow read: if member(); allow write: if admin(); }
    match /entrees/{id} { allow read: if member(); allow write: if admin(); }
    match /ajustements/{id} { allow read: if member(); allow write: if admin(); }
    match /photos/{id} { allow read: if member(); allow write: if admin(); }

    // Ventes : un vendeur crée les siennes et peut les modifier ; seul un administrateur supprime
    match /ventes/{id} {
      allow read: if member();
      allow create: if admin() || (member() && request.resource.data.vendeur == request.auth.uid);
      allow update: if admin() || (member() && resource.data.vendeur == request.auth.uid
        && request.resource.data.vendeur == request.auth.uid && !('annulee' in request.resource.data.diff(resource.data).affectedKeys()));
      allow delete: if admin();
    }
    match /clients/{id} { allow read, write: if member(); }
    match /paiements/{id} { allow read, create: if member(); allow update, delete: if admin(); }

    // Réservé au gérant et aux administrateurs
    match /prive/{id} { allow read, write: if admin(); }
    match /arrivages/{id} { allow read, write: if admin(); }
    match /marges/{id} { allow read, write: if admin(); }
    match /depenses/{id} { allow read, write: if admin(); }
    match /clotures/{id} { allow read, write: if admin(); }

    // Fiche de chaque personne : la sienne, et toutes pour les administrateurs
    match /equipe/{uid} {
      allow read: if admin() || (signed() && request.auth.uid == uid);
      allow write: if signed() && request.auth.uid == uid;
    }
  }
}
