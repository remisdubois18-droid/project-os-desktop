# D231-RECEPTION-PLACE — version reçue jamais posée à travers un lien ou une jonction

- **UC** : UC-42, UC-26
- **Décision** : décision du propriétaire du 2026-11-15, section D-226 point 8, option (a) (« corrige les points 7 et 8 comme tu recommandes ») : rien n'est lu, écrit ni protégé à travers un lien. Lancement : D-231 (ORCH).
- **Constat** : I3 de la revue de `D229-COPIES-SANS-LIEN`, recadré par ORCH après la revue des chevauchements du 2026-11-15 : une version reçue (document ou modèle) n'est pas écrite par `materialize` du magasin, mais par `placeLocated` de `src/backend/modules/sync/contents.ts` (déclarations à `locate`, `documents/index.ts`) : `copyFileAtomic` crée les dossiers par `mkdirSync({ recursive: true })` et écrit dans le dossier parent sans contrôle, puis `chmodSync(abs, 0o444)` suit un lien ; avec un « Dossier des documents » partagé, un membre qui peut y écrire peut y poser un lien ou une jonction (sous Windows, vers un chemin de volume, que `lstat` de Node ne voit pas comme un lien).
- **Résultat attendu** : dossiers du chemin, sous la racine (Dossier des documents réglé, ou dossier de l'espace), vus par `lstat` (lien refusé) et à leur place (`samePlace` de `src/backend/util/place.ts`, chemin réel qui ne se relève pas : pas de refus) avant toute création ou écriture, créés un à un ; jamais de `chmod` à travers un lien ; fichier déjà présent qui est un lien : jamais lu (signalé comme différent) ; refus : rien n'est écrit, nouvel essai à la passe suivante comme aujourd'hui ; essais rouges d'abord, mutations.
- **Hors périmètre** : `materialize` du magasin (fichiers des cartes et des réunions, dans le dossier de l'espace propre au poste) : limite écrite en D-231 ; tout autre fichier de `src/`.
- **Partage accepté** avec la branche en pause `claude/chantier-sd-documents` (zone `sync/**` par le transfert CH-113) : annonce P-6 dans sa fiche. La tranche durcit, par un passage, la pose des fonctions `UC42.replication-documents` et `UC42.contenu-espace-point`, qui restent à leurs titulaires (revue des chevauchements du 2026-11-15, précision (a)).
- **Aide locale** : elle reprend la règle de `copyLink` et d'`atItsPlace` (`D229-COPIES-SANS-LIEN`) : `samePlace` réutilisée, mêmes cas d'essai (précision (c)) ; une marche commune dans `src/backend/util/place.ts` reste possible plus tard, par ORCH seul.
- **Relance 1 (moment B, 2026-11-15, après la revue adverse)** : la décision vaut pour toute la réception et le dépôt des fichiers à `locate` du même fichier, pas seulement pour la pose :
  - `deposit`, « reprise de l'existant » (~l. 767) : `lstat` du fichier et marche des dossiers **sans création** avant `files.stage` ; un lien (même sans cible) ou un dossier hors de sa place : rien n'est lu ni rangé, la ligne reste en attente comme un contenu absent ;
  - `receive`, fichier déjà présent : même marche sans création avant `sameContentOnce` ; refus : rien n'est lu ;
  - lecture seule de la version posée remise par descripteur après la pose si elle manque (attribut commun aux liens physiques, retiré par libuv sur un volume sans suppression POSIX) ;
  - **refus silencieux** (décision réversible d'ORCH) : aucun nouveau compteur ni message dans le cycle (contrat inchangé) ; nouvel essai au cycle suivant ; limite écrite, signalement à l'écran à proposer au propriétaire.
- **Partage accepté** étendu à `deposit` (même fichier, zone SD) ; annonce P-6 complétée. Titulaires durcis par passage : UC42.replication-documents, UC42.contenu-espace-point et UC42.fichiers-c5 (COORD : reprise de l'existant de `deposit`, écrite par K en L4.7 puis reprise par DOC-1a).
- **Relance 2 (moment B, 2026-11-15, après la seconde revue adverse)**, dans les mêmes fonctions :
  - `placeLocated` : la version publiée est ouverte **une seule fois** par `openNoFollowSync` (`util/bounded-file.ts`) ; `fstat` du descripteur : fichier ordinaire de même `dev` et `ino` que le relevé `lstat`, sinon refus sans rien toucher ; empreinte calculée depuis ce descripteur ; lecture seule remise par `fchmodSync` sur ce descripteur ; retrait par chemin seulement si un nouveau `lstat` rend le même `ino` ;
  - `receive`, fichier déjà présent : même lecture par descripteur sans suivi (variante locale, `sameContentOnce` des autres appelants inchangé) ; une version de même contenu restée inscriptible (remise de la lecture seule échouée) est remise en lecture seule par descripteur au cycle suivant ;
  - marche des dossiers : mémoire **le temps d'un appel** (`receive` ou `deposit`), jamais d'un cycle à l'autre ;
  - essais : dépôt d'un contenu inconnu du point (la ligne reste « en attente », jamais « introuvable ») ; lien posé pendant la vérification de la version (cible intacte : mode et date d'accès) ; journaux rouge et vert du fichier final.
- **Hors de la tranche, inscrit en limite par ORCH** : `changeFolder` (`documents/folder.ts`) et `copyFileAtomic` (`util/files.ts`).

## Fichiers attribués

- `src/backend/modules/sync/contents.ts` (seulement `placeLocated`, `receive` pour les déclarations à `locate`, la « reprise de l'existant » de `deposit` pour ces déclarations, `existingAt` et des aides locales)
- `tests/integration/d231-reception-place.test.ts`
