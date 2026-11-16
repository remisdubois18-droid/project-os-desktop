# D231-MODELES-SANS-LIEN — modèles de documents jamais écrits ni protégés à travers un lien

- **UC** : UC-23 (import d'un modèle et d'une version), UC-24 (publication)
- **Clos le 2026-11-16 (D-232)** : relance 5 (`d70f52a6`) intégrée en `b70e5008`, correctifs d’ORCH `1ea03ffb`, `7cbc13af`, `6bac8d62`, `bfbd5fb7` et `a83ba773` (source choisie sous la racine : `readChosenSource`, `chosenNodeVerdict`, `readBoundedFd`) ; vérification complète : `docs/revue/VERIFICATION_D232_2026-11-16.md`. Points 15 et 16 au propriétaire. Rien rejoué sous Windows (troisième recette après D-233).
- **Décision** : décision du propriétaire du 2026-11-15, section D-226 point 8, option (a). Lancement : D-231 (ORCH).
- **Constat** : m7 de la revue de `D229-COPIES-SANS-LIEN` : le dossier d'un modèle (`files/documents/modeles/<id>`) n'est pas parcouru ; l'import d'une nouvelle version écrit à travers un lien de dossier ; la publication fait un `chmodSync(…, 0o444)` qui suit un lien posé à la place du fichier.
- **Résultat attendu** : `storeTemplateFile`, `addFromLibrary`, l'import d'une version de modèle et `publishTemplateVersion` : chaque dossier du chemin sous la racine des documents vu par `lstat` et à sa place avant d'écrire ; jamais de `chmod` à travers un lien (relevé `lstat` d'abord, ou descripteur ouvert sans suivre de lien) ; essais rouges d'abord, mutations.
- **Frontière avec `D231-PAQUET-WX`** (revue des chevauchements du 2026-11-15) : cette tranche garde l'appel d'`anonymizedCopy`, le choix et le retrait du temporaire `.anon` dans `storeTemplateFile` ; elle ne réécrit pas l'écriture exclusive de `out` (à `D231-PAQUET-WX`) et rejoue ses essais après l'intégration de celle-ci.
- **Fonctions appelées, jamais modifiées** : `atItsPlace`, `COPY_PLACE`, `copyLink`, `removeQuietly` (`D229-COPIES-SANS-LIEN`, close), `samePlace` (`src/backend/util/place.ts`).
- **Partage accepté** avec la branche en pause `claude/chantier-sd-documents` (zone `documents/**`) : ses blocs de `service.ts` sont des fonctions des documents, aucune des modèles (revue des chevauchements) ; annonce P-6 dans sa fiche.
- **UC-23 et UC-24** : les fonctions restent à leurs titulaires (FORMATS, clos, puis COORD) ; cette tranche ne fait que durcir l'écriture des fichiers (constat `UC_PARTAGE` du contrôle, tranché par écrit, précision (d)).
- **Ordre d'intégration** : `D231-PAQUET-WX` avant `D231-MODELES-SANS-LIEN`, dont les essais sont rejoués après (précision (e)).
- **Relance 1 (moment B, 2026-11-15, après la revue adverse)** :
  - **le point fait foi** (règle de D229-COPIES-SANS-LIEN, revue B1-a) : `publishTemplateVersion` et `discardTemplateDraft` rejoués sur un poste qui les reçoit ne sont **jamais refusés** ; la base est mise à jour ; rien n'est lu, protégé ni retiré à travers un lien ; l'historique le dit ; le refus ne vaut que pour le geste local ;
  - `discardTemplateDraft` : même marche des dossiers avant `removeQuietly` (fichier hors de l'espace jamais déprotégé ni supprimé) ;
  - `storeTemplateFile` : relecture du temporaire `.anon` sans suivre de lien (descripteur ouvert sans suivi, type contrôlé) ;
  - essais : `it.skipIf` là où un lien ne peut pas être créé, attentes de mode portables sous Windows, cas d'un dossier du chemin lié pour la publication.
- **Fonctions ajoutées** : `discardTemplateDraft`, la relecture de `.anon` dans `storeTemplateFile`.
- **Relance 2 (moment B, 2026-11-15, après la seconde revue adverse)**, dans les mêmes fonctions :
  - `addFromLibrary` et `storeTemplateFile` : le paquet de la bibliothèque et la copie anonymisée `.anon` sont produits dans un **dossier de travail privé** (`runInWorkDirectory`, comme `exportTemplateFile`), jamais dans `files/documents/modeles/<id>/` ; inspection, taille et empreinte tirées de ce dossier privé ou des octets écrits, jamais d'une relecture par chemin de la cible ;
  - essais : ouverture silencieuse du rejeu reçu (lien posé entre l'inscription et l'ouverture), chemin d'échec de `writeNewTemplate`, second relevé de `discardTemplateDraft`, abandon dans le parcours sain, rejeu de source `point`, import d'un modèle au nom long non latin par l'appelant.
- **Fonction ajoutée** : le chemin d'échec de `writeNewTemplate` (retrait du fichier, déjà touché en relance 1).
- **Relance 3 (moment B, 2026-11-15, après la troisième revue adverse)**, dans les mêmes fonctions :
  - `storeTemplateFile` : la source est lue **une seule fois** ; ces octets sont écrits dans le dossier de travail privé, inspectés là (contrôle du contenu actif compris), anonymisés à partir de cette copie privée ; inspection, taille, empreinte et octets rangés viennent de la même lecture ; source de l'espace (`copyTemplate`) lue sans suivre de lien et refusée si son empreinte diffère de celle de sa ligne ;
  - dossier de travail privé par le contrat commun `runInWorkDirectory` (reprises du retrait comprises) : `storeTemplateFile`, `addFromLibrary`, `importTemplate`, `copyTemplate` et l'import d'une version deviennent asynchrones (mêmes fonctions des modèles ; les gestionnaires de `documents/index.ts` rendent déjà des promesses) ;
  - rejeu reçu de `publishTemplateVersion` : descripteur ouvert en silence dans la transaction juste après le relevé ; un lien vu là : « rien protégé » dans l'historique, jamais un refus ;
  - publication : après l'ouverture sans suivi, dossiers du chemin revus et identité du descripteur recoupée avec le chemin (refus pour un geste local ; « rien protégé » pour un rejeu reçu) ;
  - essais X3 et X3b de `D229-COPIES-SANS-LIEN` transposés sur le nouvel invariant (aucun temporaire sous `modeles/<id>/`), sans les affaiblir.
- **Fonctions ajoutées** : `importTemplate` et `copyTemplate` (passage en asynchrone et lecture unique de la source) ; essais X3 et X3b de `tests/integration/d229-copies-sans-lien-r2.test.ts` (attribués par ORCH pour cette relance, le reste du fichier n'est pas touché).
- **Relance 4 (moment B, 2026-11-16, après la quatrième revue adverse)**, dans les mêmes fonctions et les mêmes fichiers :
  - lien physique : un fichier de version qui a plus d’un nom (`nlink` supérieur à 1 au `fstat` du descripteur) est traité comme un lien à la publication (refus au geste local, « rien protégé » au rejeu reçu, aucun `fchmod`) ; à l’import d’une version, une cible déjà présente qui a plus d’un nom est refusée avant toute écriture (jamais remise en écriture par chemin) ;
  - source choisie sous la racine des documents ou de l’espace (import, ajout d’une version) : lue sans suivre de lien, dossier lié refusé, comme `copyTemplate` (consigne m1 de la relance 3, décision du propriétaire, section D-226 point 8) ;
  - essais de l’import anonymisé (réglage par défaut) : l’anonymisation part de la copie privée (variante P3 et variante EC-31 : source réécrite après la première inspection) ;
  - messages exacts : identité différente sans lien (« a changé pendant la publication »), source changée pendant la lecture d’un import (« rien n’a été importé ») ; titre d’essai corrigé ; import mort retiré ;
  - hors de la tranche, corrigés par ORCH à l’intégration (fichiers non attribués) : `tests/integration/access-sources.test.ts` (rejets non traités depuis le passage en asynchrone) et `tests/integration/documents-export-r41.test.ts` (dossier de travail de l’import compté avec ceux des exports).
- **Relance 5 (moment B, 2026-11-16, après la cinquième revue adverse ; base : integ-g48 avec D231-PAQUET-WX intégrée)**, dans les mêmes fonctions et les mêmes fichiers :
  - fichier de version à plusieurs noms : texte propre (« ce fichier a un autre nom ailleurs sur le disque (lien physique) »), jamais « remplacé par un lien » ni « remettez-le à sa place » ; limite écrite : la copie précédente d’un réalignement peut garder un second nom et faire refuser la publication de ce brouillon (`realign.ts`, hors de la tranche) ;
  - abandon d’un brouillon et chemin d’échec de l’inscription (`discardTemplateDraft`, `removeTemplateFile` des modèles) : un fichier à plusieurs noms n’est jamais remis en écriture ; sous Windows (le retrait d’un fichier en lecture seule en retire l’attribut, commun aux deux noms), rien n’est retiré et l’historique le dit ;
  - source choisie sous la racine des documents ou de l’espace : ouverte sans suivre de lien, refusée si elle a plusieurs noms ; chemin normalisé une fois (`resolve`) pour le contrôle, la taille et la lecture (`…/lien/../x` ne contourne plus la marche) ;
  - comptes exacts du rendu.

## Fichiers attribués

- `src/backend/modules/documents/service.ts` (seulement les fonctions des modèles : `storeTemplateFile`, `addFromLibrary`, `importTemplate`, `copyTemplate`, import d'une version de modèle, `publishTemplateVersion`, `discardTemplateDraft`, le chemin d'échec de `writeNewTemplate`, chemins `files/documents/modeles/…`)
- `tests/integration/d231-modeles-sans-lien.test.ts`
- `tests/integration/d229-copies-sans-lien-r2.test.ts` (essais X3 et X3b seulement, relance 3)
