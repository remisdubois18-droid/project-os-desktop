# Consigne de la tranche x-b1 (mandat D-288, vague 6)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-x-b1`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/x-b1.md`.
- Taille : M.
- Passage au registre : CH-344.
- Cadrage : coordination, en lecture seule, sur `3a8b4169a`. Les numéros de ligne ci-dessous ont été lus sur cette révision :
  revérifie-les.

**Décisions du propriétaire à respecter** (texte dans `docs/DECISIONS.md`) :
- **D-288** : le chef de projet fait tout geste de gestion de projet dans Project OS. Ici : après la perte de son poste, il sait
  ce qui est restauré et ce qui manque, sans ouvrir l'explorateur de fichiers.
- **D-289 Q4** : la V1 est un poste Windows pour le chef de projet seul, sans serveur ni comptes.
- **D-44** : la restauration « comme copie » reste refusée quand les documents sont dans le dossier partagé.
- **D-33** (contexte) : un poste neuf indique son « Dossier des documents » à la restauration ; aucun poste ne reste dans
  l'impasse.

**Question ouverte qui ne te concerne pas.** Q9 (restaurer quand le partage est indisponible ; archive qui emporte les pièces
du partage) reste ouverte. Elle vise EXT-B2 et EXT-B3, hors tranche. Le refus d'aujourd'hui, partage injoignable, ne change
pas.

**Lectures de la coordination, retenues comme choix prudents et réversibles.** Écris-les dans ta note comme « à confirmer ».
- **Diagnostic informatif seulement.** Il s'ajoute au résultat de la restauration. Il ne refuse rien et ne change rien à ce
  qui est restauré.
- **Copie toujours refusée** avec des documents dans le dossier partagé (D-44), avant comme après.
- **Empreinte complète.** Chaque pièce du partage est lue en entier et comparée à l'empreinte enregistrée. La progression
  est montrée ; l'annulation reste possible.
- **Lecture impossible.** Une pièce qu'on ne peut pas lire (accès refusé, erreur d'entrée-sortie) est dite « non vérifiée ».
  Elle ne fait jamais échouer la restauration.
- **Liste bornée à 50 lignes**, avec le nombre total.
- **Aucune nouvelle exécution du diagnostic après coup.** Il est calculé une fois, à la restauration. Le rejouer « au retour
  du partage » relève de Q9 (tranche X-B2).

## 1. Titre, geste du chef de projet, lignes couvertes

**Titre.** « Restaurer et savoir ce qui manque : diagnostic des pièces du dossier partagé, PV visé rouvert après restauration ».

**Geste.** Le PC de Claire est perdu. Sur un PC neuf, elle restaure la sauvegarde chiffrée du 4 décembre de l'espace
« Interventions réseau ». Elle indique le dossier partagé `Z:\Documents ProjectOS`. L'écran « Espace restauré » lui dit :
- « 9 pièces restaurées depuis la sauvegarde » ;
- « 14 pièces présentes dans le dossier partagé » ;
- « 2 pièces manquantes ou différentes ». La liste suit : « École des Tilleuls — PV de recette, version 2 : introuvable » ;
  « École des Tilleuls — Plan de câblage, version 3 : autre contenu que la version enregistrée ».

Elle ouvre l'espace, puis le PV de recette visé : elle lit son contenu, son numéro de version et son visa « Favorable ».

**Lignes couvertes.**
- **EXT-B1** : diagnostic en trois classes après la restauration.
- **EXT-B6** : guide 02, § Restaurer.
- **EXT-B5** : e2e enchaîné « PV visé rouvert après restauration ». La partie « compte limité » est hors V1 (D-291 Q25 : pas de
  comptes) : limite écrite.
- **EXT-B4** : étude seulement, dans ta note. Aucun code.

## 2. Fichiers attribués

Produit :
- `src/core/contracts/api/backup.ts` : **ajout seul**. Un type exporté pour le diagnostic et le champ facultatif
  `RestoreResult.documents` (`RestoreResult` est l. 212-219). Tu es seule à modifier ce contrat pendant la vague.
- `src/backend/modules/backup/index.ts` : gestionnaire `backup.restore` **seulement** (l. 391-404). Il transmet le
  diagnostic au résultat (l. 403).
- `src/backend/modules/backup/archive.ts`, et seulement :
  - `RestoredArchive` (l. 854-860) : champ du diagnostic ;
  - `restoreArchive` (l. 907-983) : appel du diagnostic avant la publication de l'espace ;
  - `excludedDocuments` (l. 273) : le mot `export`, rien d'autre.
- `src/backend/workspace/shared-documents-diagnostic.ts` (neuf) : le calcul. Il n'importe aucun module (`src/backend/modules/**`).
- `src/renderer/features/backup/RestoreBackupDialog.tsx` : écran « Espace restauré » (l. 221-258), et la phase de progression
  si elle s'y affiche.
- `src/renderer/features/backup/RestoreDiagnostic.tsx` (neuf, si un composant à part est plus clair).
- `src/renderer/features/backup/restore-diagnostic.css` (neuf, seulement si une règle de style est nécessaire). `backup.css`
  existait au commit `990da057` : garde UI-SOMBRE, aucune déclaration n'y est ajoutée.

Documentation :
- `docs/guide/02-espace-sauvegarde.md` : § Restaurer **seulement** (l. 147-162).
- `docs/chantiers/mandat-autonomie/livraisons/x-b1.md` (neuf), avec la section « Étude EXT-B4 ».

Essais (neufs) :
- `tests/unit/mandat-x-b1-diagnostic.test.ts` ;
- `tests/integration/mandat-x-b1-restauration.test.ts` ;
- `tests/unit-web/mandat-x-b1-ecran.test.ts` ;
- `tests/e2e/mandat-x-b1-pv-vise-restaure.spec.ts`.

## 3. Fichiers en lecture seule et passages à demander

**Transferts faits par la coordination avant ton lancement** (tu n'as rien à demander pour eux) :
- zones closes de SAV (`UC03.sauvegarde`, `UC03.restaurer-copie`), P4C (`UC42.dossier-poste-neuf`) et P4G
  (`UC03.restauration-avertissement-copie`) ;
- accord P-6 de SAV-FINALISATION : il ne lui reste que T-F, la clôture, tenue par la coordination ;
- annonce P-6 à EQUIPE-DROITS (en pause), qui tient `src/renderer/features/backup/**` (`UC03.boutons-absents`), pour
  `RestoreBackupDialog.tsx`.

**Interdits** :
- toute la zone SD (en pause) : `src/backend/modules/documents/folder.ts`, `src/backend/modules/documents/service.ts`,
  `src/renderer/features/documents/**`, les essais `documents*` ;
- `src/renderer/features/projects/ProjectPage.tsx` ;
- `src/core/backup/format.ts` : le manifeste ne change pas ;
- `src/core/access/**` (dont `catalog.ts`) : aucun droit nouveau.

**En lecture seule, à réutiliser sans les modifier** :
- `src/backend/workspace/station-folder.ts` : `folderHoldsDocument` (l. 54-66), `checkNewStationFolder` (l. 22-32),
  `rangesDocumentsInSharedFolder` (l. 41-48) ;
- `src/backend/workspace/integrity.ts` : `EXCLUDED_DOCUMENTS_META` (l. 15), `requiredFiles` (l. 112-140) ;
- `src/backend/util/hash.ts` : `sha256File` (l. 38) ;
- `src/backend/workspace/manager.ts`, `src/renderer/features/backup/{BackupPage,common}.tsx`, `src/renderer/shell/Welcome.tsx`,
  `src/backend/modules/backup/{export,anonymize,crypto,schedule,schedule-store,synced-folder,stream-zip,operation}.ts`.

**Essais existants.** S'il en devient un faux (par exemple `tests/integration/backup-dossier-documents.test.ts`), n'y touche
pas. Écris le passage dans ta note : fichier, ligne, attente, raison.

## 4. Instructions d'implémentation

### 4.1 Ce qui existe (lu sur la base)

- **Inspection.** Elle compte les pièces rangées dans le partage :
  - `BackupInspection.sharedDocuments` (`backup.ts:205-209`) ;
  - calcul en `archive.ts:772-774` ;
  - phrase en `archive.ts:784`.
- **Liste des pièces exclues.** La sauvegarde l'inscrit dans l'instantané de la base (`archive.ts:374-387`, clé
  `EXCLUDED_DOCUMENTS_META`). `excludedDocuments` la relit (`archive.ts:273-282`).
- **Refus d'aujourd'hui** :
  - sans dossier réglé : `archive.ts:775-781` ;
  - copie : `archive.ts:949-951` ;
  - dossier injoignable : `index.ts:400`, puis `station-folder.ts:28-29`.

  Ils ne changent pas.
- **Ouverture.** Elle ne contrôle pas les pièces quand un dossier est réglé (`manager.ts:293`). Une pièce absente ne se voit
  qu'à l'ouverture de sa version : « introuvable … dans le dossier des documents » (`documents/service.ts:1112`, avec
  `documents/folder.ts:135-138`).
- **Résultat de la restauration.** Il ne rend que le dossier, l'espace, le résumé et la copie (`index.ts:403`). L'écran
  « Espace restauré » ne montre que le résumé (`RestoreBackupDialog.tsx:221-258`).

### 4.2 Le diagnostic

**Où.** Dans `restoreArchive`, après la vérification et la création éventuelle de la copie, **avant** l'écriture du manifeste
de l'espace et le renommage final (l. 958-963). Une annulation pendant le diagnostic annule donc toute la restauration, sans
rien laisser, comme aujourd'hui. `restoreArchive` ouvre la base de la préparation en lecture, relit la liste par
`excludedDocuments` et appelle le calcul de `shared-documents-diagnostic.ts`. Le dossier vient du rappel `documentsFolderOf`
déjà passé (l. 915).

**Le calcul** (fichier neuf, sans aucun module importé ; progression et annulation passées en fonctions) :
- **Pièces** = fichiers des versions de documents et de modèles (`requiredFiles`, tables `document_versions` et
  `document_template_versions`).
- **Classe 1, « restaurées depuis la sauvegarde »** : les pièces qui ne sont pas dans la liste exclue.
- **Classe 2, « présentes dans le dossier partagé »** : pièces de la liste trouvées par `folderHoldsDocument`, avec la même
  empreinte que la base (`sha256File`).
- **Classe 3, « manquantes ou différentes »**, en trois états :
  - `missing` : introuvable ;
  - `altered` : autre contenu que la version enregistrée ;
  - `unverified` : lecture impossible.
- **Lignes de la liste** (au plus 50, avec le nombre total) :
  - nom du projet ;
  - référence et titre du document, ou nom du modèle ;
  - numéro de version ;
  - état.

  Jamais un chemin interne : il porte l'identifiant du document. Tri : projet, document, version.
- **Progression** : phase « Contrôle des pièces du dossier partagé », octets lus sur octets attendus, `currentEntry` à `null`.
- **Pas de liste exclue** (documents dans la sauvegarde) : classe 1 seule ; les classes 2 et 3 valent zéro.

**Contrat** (proposition, à garder simple) : un type exporté avec les trois nombres de classe, le nombre de chaque état, la
liste bornée et son total, et `RestoreResult.documents?: <ce type>`. Absent : l'ancien producteur ; l'écran reste celui
d'aujourd'hui. Propose dans ta note la ligne de `docs/CONTRACTS.md` § 8.

**Gestionnaire** (`index.ts:403`) : il rend le champ quand `restoreArchive` le donne. Rien d'autre ne change dans
`backup.restore`.

### 4.3 L'écran « Espace restauré »

- Sous le résumé, trois lignes :
  - « N pièces restaurées depuis la sauvegarde » ;
  - « N pièces présentes dans le dossier partagé » ;
  - « N pièces manquantes ou différentes ».

  Puis la liste, et « … et N autres » au-delà de 50.
- Une phrase dit quoi faire : demander au responsable du partage de le restaurer ; ouvrir une version manquante dira
  « introuvable ».
- Pluriels par `plural()` ; aucun « (s) » ; « Project OS » en deux mots.
- La liste se lit au clavier. Elle a un nom accessible.

### 4.4 Le guide 02, § Restaurer

Ajoute, en phrases courtes :
- le champ « Dossier des documents partagé de l'entreprise » :
  - quand il apparaît ;
  - il doit être joignable et inscriptible ;
  - sinon « Rien n'a été créé » ;
- le refus de la copie, avec « À l'identique » présélectionné ;
- le diagnostic de l'écran « Espace restauré » et la conduite pour une pièce manquante ;
- que, le partage injoignable, la restauration reste refusée aujourd'hui. Ne promets rien d'autre (Q9).

Aucune image nouvelle. Le tableau des états (l. 10) ne change pas.

### 4.5 Étude EXT-B4, dans ta note

En une page au plus :
- ce que la sauvegarde garde déjà : chemins exclus, empreinte et taille de chaque version ;
- ce que le diagnostic dit après une restauration du partage par la DSI à une autre date ;
- ce qui manque : rejouer le diagnostic plus tard, accord avec la politique de sauvegarde du partage, archive autonome (Q9) ;
- une recommandation.

Aucune modification du manifeste.

## 5. Recette

**Essais rouges d'abord**, prouvés sur la base avec les seuls fichiers d'essai neufs.

**Unitaire** `tests/unit/mandat-x-b1-diagnostic.test.ts` :
- classement en trois classes et trois états ;
- borne de 50 et total ;
- tri ;
- libellés sans chemin ni identifiant ;
- sauvegarde sans liste exclue.

**Intégration** `tests/integration/mandat-x-b1-restauration.test.ts` : espace dont les documents sont dans un dossier
partagé, sauvegarde chiffrée, puis restauration à l'identique dans un autre dossier avec `documentsFolderPath`.
- **Cas nominal** : toutes les pièces présentes.
- **Panne 1** : une pièce retirée du partage, `missing`.
- **Panne 2** : une pièce réécrite, `altered`.
- **Panne 3** : une pièce illisible, `unverified`. La restauration réussit quand même.
- **Borne** : plus de 50 pièces manquantes.
- **Sans dossier partagé** : classe 1 seule.
- **Copie** : toujours refusée, rien de créé.
- **Partage injoignable** : toujours refusé, rien de créé (non-régression EXT-B2).
- **Annulation pendant le diagnostic** : aucun espace créé, aucun dossier laissé.
- **Ancien appel** sans dossier proposé, dossier déjà réglé sur le poste : même diagnostic.

**Écrans (unit-web)** `tests/unit-web/mandat-x-b1-ecran.test.ts` :
- les trois lignes, la liste, « … et N autres », l'état « non vérifiée » ;
- résultat sans le champ : écran d'aujourd'hui ;
- pluriels.

**e2e** `tests/e2e/mandat-x-b1-pv-vise-restaure.spec.ts`. Modèle : `documents-dossier-poste-neuf.spec.ts` (l. 36-112, second
bac à sable = poste neuf).

1. Poste d'origine :
   - espace, dossier partagé réglé ;
   - PV de recette généré, version 2 enregistrée ;
   - visa « Favorable » inscrit sur la version 2 (chemin de `documents-natif-pv.spec.ts`, l. 95-106) ;
   - sauvegarde **chiffrée**, avec mot de passe.
2. **Panne** : une autre pièce est retirée du partage.
3. Poste neuf :
   - « Restaurer une sauvegarde… », mot de passe, « À l'identique », dossier partagé ;
   - l'écran « Espace restauré » dit 1 pièce manquante et la nomme ;
   - ouverture de l'espace ;
   - le PV visé : contenu lu dans Project OS, version 2, visa « Favorable » sur la version 2, historique du visa retrouvé
     (une restauration à l'identique n'écrit rien au Journal : seule la copie y est inscrite, `archive.ts:881-882`).
4. **Réouverture** : l'application est fermée puis relancée sur le même poste neuf. L'espace se rouvre, le PV et son visa
   sont là.
5. **Partage indisponible** : le dossier partagé est renommé. L'ouverture de la version dit « introuvable … injoignable ».
   Il est rétabli : la version se relit.

Limites à écrire :
- le vrai partage SMB et le poste Windows sont « à qualifier » (Q12) ;
- la partie « compte limité » est hors V1 (D-291 Q25).

**Mutations**, une à une. L'essai doit rougir ; restaure ; note.
1. Présence seule, sans empreinte : l'altéré passe pour présent.
2. Borne retirée.
3. Erreur de lecture propagée : la restauration échoue au lieu de « non vérifiée ».
4. Garde de la copie retirée (`archive.ts:949-951`).
5. Diagnostic calculé après le renommage final : un espace reste après une annulation.
6. Écran sans la classe « manquantes ou différentes ».
7. Chemin interne montré à la place du libellé.

**Essais voisins à rejouer** :
- vitest :
  - suites complètes `tests/unit/`, `tests/unit-web/`, `tests/integration/` (contrat changé) ;
  - en particulier `backup.test.ts`, `backup-dossier-documents.test.ts`, `documents-dossier-poste-neuf.test.ts`,
    `documents-dossier-accueil.test.ts`, `backup-restore-dossier-cree.test.ts`, `backup-restore-lecture-seule.test.ts`,
    `backup-interruptions.test.ts`, `sav-1b-toujours-chiffree.test.ts`, `sav-6b-dossier-synchronise.test.ts` ;
  - `sav-fin-contrat`, `restore-created-chain` ;
  - `backup-restauration-copie`, `restauration-alerte-dossier`, `sav-6b-avis-dossier`.
- e2e :
  - le tien ;
  - `documents-dossier-poste-neuf`, `documents-dossier-accueil`, `documents-dossier-partage` ;
  - `w3-4-a-sauvegarde-restauration`, `w3-4-a2-restauration-refus`, `resilience` ;
  - `sav-6b-dossier-synchronise`, `sav-1b-sauvegarde-chiffree` ;
  - `documents-natif-pv`, `bao21-visa`, `d234-changement-dossier`.
- `node docs/guide/verifier-guide.mjs`.

## 6. Contrat, migration, droit, taille

- **Contrat d'API** : ajout seul dans `backup.ts`, un type et un champ facultatif. Aucune méthode nouvelle.
- **Migration** : aucune.
- **Droit** : aucun. `backup.restore` garde sa ligne du catalogue (`catalog.ts:298`).
- **Format de sauvegarde** : inchangé.
- **Taille : M.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet (`git fetch --unshallow origin`, puis `990da057` présent).
2. Lance `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
3. Écris ta note : lignes couvertes et preuves, changements visibles, contrat, fichiers, commandes et résultats chiffrés,
   mutations, commits, choix à confirmer, étude EXT-B4, passages, limites (Q12, D-291 Q25).
4. Pousse ta branche : `git push -u origin claude/mandat-x-b1`.
5. Termine par un message court en français : branche, hash complet de la tête, statut, ce qui reste ouvert.
