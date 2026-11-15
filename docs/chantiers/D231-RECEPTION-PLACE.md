# D231-RECEPTION-PLACE — version reçue jamais posée à travers un lien ou une jonction

- **UC** : UC-42, UC-26
- **Décision** : décision du propriétaire du 2026-11-15, section D-226 point 8, option (a) (« corrige les points 7 et 8 comme tu recommandes ») : rien n'est lu, écrit ni protégé à travers un lien. Lancement : D-231 (ORCH).
- **Constat** : I3 de la revue de `D229-COPIES-SANS-LIEN`, recadré par ORCH après la revue des chevauchements du 2026-11-15 : une version reçue (document ou modèle) n'est pas écrite par `materialize` du magasin, mais par `placeLocated` de `src/backend/modules/sync/contents.ts` (déclarations à `locate`, `documents/index.ts`) : `copyFileAtomic` crée les dossiers par `mkdirSync({ recursive: true })` et écrit dans le dossier parent sans contrôle, puis `chmodSync(abs, 0o444)` suit un lien ; avec un « Dossier des documents » partagé, un membre qui peut y écrire peut y poser un lien ou une jonction (sous Windows, vers un chemin de volume, que `lstat` de Node ne voit pas comme un lien).
- **Résultat attendu** : dossiers du chemin, sous la racine (Dossier des documents réglé, ou dossier de l'espace), vus par `lstat` (lien refusé) et à leur place (`samePlace` de `src/backend/util/place.ts`, chemin réel qui ne se relève pas : pas de refus) avant toute création ou écriture, créés un à un ; jamais de `chmod` à travers un lien ; fichier déjà présent qui est un lien : jamais lu (signalé comme différent) ; refus : rien n'est écrit, nouvel essai à la passe suivante comme aujourd'hui ; essais rouges d'abord, mutations.
- **Hors périmètre** : `materialize` du magasin (fichiers des cartes et des réunions, dans le dossier de l'espace propre au poste) : limite écrite en D-231 ; tout autre fichier de `src/`.
- **Partage accepté** avec la branche en pause `claude/chantier-sd-documents` (zone `sync/**` par le transfert CH-113) : annonce P-6 dans sa fiche. La tranche durcit, par un passage, la pose des fonctions `UC42.replication-documents` et `UC42.contenu-espace-point`, qui restent à leurs titulaires (revue des chevauchements du 2026-11-15, précision (a)).
- **Aide locale** : elle reprend la règle de `copyLink` et d'`atItsPlace` (`D229-COPIES-SANS-LIEN`) : `samePlace` réutilisée, mêmes cas d'essai (précision (c)) ; une marche commune dans `src/backend/util/place.ts` reste possible plus tard, par ORCH seul.

## Fichiers attribués

- `src/backend/modules/sync/contents.ts` (seulement `placeLocated`, la pose à `locate` de `receive` et une aide locale)
- `tests/integration/d231-reception-place.test.ts`
