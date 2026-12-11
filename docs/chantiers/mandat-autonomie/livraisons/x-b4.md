# Livraison x-b4 — rejouer le diagnostic des pièces après le retour du partage, date de la sauvegarde du partage à demander (mandat D-288, vague 9)

- Branche `claude/project-thread-fejf7f` (branche désignée par la session ; COMMUN § 6). Base `6a8f3df1860e73a21479901aa3460b4e06a32912`
  (branche `claude/mandat-autonomie-cp`). Registre : CH-375.
- Ligne : **EXT-B4, partie sans Q9** ; observation « même PC » de x-b1 (A9 de `cadrage/v8-inventaire-reste.md`).
- Décisions respectées : D-288, D-289 (poste seul), D-291 Q25 (pas de comptes en V1 : accès limité essayé comme espace d'équipe simulé),
  D-292. **Q9 reste ouverte et n'est pas touchée** : la restauration avec un dossier proposé injoignable reste refusée ; l'archive
  autonome n'est pas faite. Choix de la coordination appliqué : le rejeu sur un espace ouvert ne dépend pas de Q9.
- Volet « fichier altéré » des documents (zone SD) : **hors tranche**, non touché.
- Données fictives (Claire, Bob, Ève, « Interventions réseau », « École des Tilleuls »).
- **Statut : livré sur la branche, non intégré** (relance 1 faite, voir sa section). L'entrée du catalogue des droits est posée ; reste
  le recalage des totaux de `equipe-droits-s2b-totaux`, fait par la coordination à l'intégration (delta ci-dessous). « Terminé » attend
  l'intégration et la vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Après une restauration, quand la DSI a rétabli ou restauré le dossier partagé, Claire ouvre « Sauvegarde et restauration », carte
« Pièces des documents », et clique **Rejouer le diagnostic des pièces**. L'écran dit, sans rien changer, combien de pièces sont
présentes et lesquelles manquent ou diffèrent, et la date de la sauvegarde du partage à demander à la DSI. Si le partage est encore
injoignable, l'écran le dit, et rien d'autre.

## Lignes couvertes et preuves

| Ligne | Preuve |
|---|---|
| Rejeu sur l'espace ouvert, quatre classes (dans l'espace, présentes, manquantes, différentes ; plus « non vérifiée ») | unitaire `tests/unit/mandat-x-b4-rejeu.test.ts` ; intégration `tests/integration/mandat-x-b4-rejeu.test.ts` (partage injoignable → rétabli incomplet → complet) ; e2e |
| Date de la sauvegarde du partage à demander : création de la plus récente pièce introuvable ou d'un autre contenu ; une pièce non vérifiée ne la déplace pas ; au-delà des 50 lignes, toutes les pièces comptent | unitaire (3 cas) ; intégration (date = création de la plus récente des deux pièces) ; écran ; e2e |
| Partage encore injoignable : état distinct, rien d'autre (aucune pièce lue, aucune liste, aucune date) | unitaire (dossier absent, lien cassé, fichier) ; intégration (aucune empreinte lue) ; écran ; e2e |
| Lecture seule : rien d'écrit dans le partage, la base, le Journal, le rattachement | unitaire (`total_changes()`, contenu du partage, rattachement) ; intégration (contenu du partage, nombre d'événements) ; e2e (contenu du partage) |
| Compte sans droit de sauvegarde : aucun geste | intégration, espace d'équipe simulé : Observateur refusé (`FORBIDDEN`), aucune pièce lue ; rôle qui n'a que la méthode nommée, sans droit de sauvegarde : refusé ; carte affichée seulement avec `backup.create` (écran) |
| Opération longue : progression (« Contrôle des pièces du dossier partagé », genre `inspect`) et annulation | intégration (`backup.progress`, `backup.cancel`, `CANCELLED`, rejouable ensuite) ; unitaire |
| Pannes de concurrence : espace fermé pendant le rejeu, dossier changé pendant le rejeu | intégration (`CONFLICT`) ; unitaire (`CONFLICT`, l'ancien rattachement n'est pas remis) |
| Même PC (observation x-b1) | intégration : sauvegarde sans liste exclue, dossier réglé ensuite, restauration sur le même poste → `stationFolder: true`, puis le rejeu lit les 2 pièces dans le partage ; poste neuf → pas d'avis ; écran ; e2e (pas d'avis sur poste neuf) |
| Geste réel (D-288) | e2e `tests/e2e/mandat-x-b4-rejeu-diagnostic.spec.ts`, application construite : restauration par l'écran sur un poste neuf, partage renommé → message seul ; rétabli incomplet (PV retiré, plan réécrit) → 0 / 2, les deux lignes nommées, date à demander ; pièces remises → 2 présentes, plus de date |
| Guide | `docs/guide/02-espace-sauvegarde.md`, § Restaurer seulement |

Non couvert : la « restauration sans partage » et l'archive autonome (Q9, X-B2) ; le volet « fichier altéré » (zone SD) ; un vrai
partage SMB et Windows (Q12).

## Changements visibles

- Page « Sauvegarde et restauration » : carte nouvelle **Pièces des documents**, bouton **Rejouer le diagnostic des pièces**, affichée
  avec le droit de sauvegarder l'espace. Résultat :
  - partage injoignable : bandeau « Le dossier partagé des documents est encore injoignable : aucune pièce n'a pu être contrôlée.
    Rétablissez l'accès (lecteur réseau, connexion), puis rejouez le diagnostic. », seul ;
  - sinon : « Diagnostic rejoué le … », puis le bloc du diagnostic (titre « Résultat du diagnostic »), dont la première ligne dit
    « N pièces rangées dans l'espace » au lieu de « restaurées depuis la sauvegarde » ;
  - espace sans dossier partagé : « Cet espace ne range pas ses documents dans un dossier partagé sur ce poste : toutes ses pièces sont
    dans l'espace. »
- Diagnostic (rejeu et écran « Espace restauré ») : phrase nouvelle quand des pièces sont introuvables ou d'un autre contenu :
  « Demandez à la DSI une restauration du dossier partagé depuis une sauvegarde faite après le JJ/MM/AAAA HH:MM : c'est la date de la plus
  récente des pièces manquantes ou différentes. » (minute arrondie au-dessus).
- Écran « Espace restauré », même PC : « Ce poste range déjà les documents de cet espace dans un dossier partagé : à l'ouverture, les
  pièces y seront lues, pas dans l'espace restauré. Rejouez le diagnostic des pièces depuis la page Sauvegarde pour les contrôler. »
- Racine du partage qui est un lien cassé, une jonction vers un partage absent ou un fichier : désormais « injoignable » (avant, à la
  restauration, ses pièces étaient « introuvables »). Plus prudent ; les essais x-b1 restent verts.
- Rien d'autre ne change pour les projets existants : la restauration, son refus et son diagnostic sont inchangés, à part la phrase de
  date et l'avis « même PC ».

## Contrat et migration

- `src/core/contracts/api/backup.ts`, **ajout seul** : méthode `backup.diagnoseDocuments` (sans paramètre) ; types `DocumentsReplay`,
  `DocumentsReplayFolder` ; champs facultatifs `RestoredDocumentsDiagnostic.requestFrom?` et `RestoredDocumentsDiagnostic.stationFolder?`.
- **Aucune migration.**
- Ligne proposée pour `docs/CONTRACTS.md` § 8 :

  `| 2026-12-10 | src/core/contracts/api/backup.ts (backup.diagnoseDocuments, DocumentsReplay, DocumentsReplayFolder, RestoredDocumentsDiagnostic.requestFrom?, RestoredDocumentsDiagnostic.stationFolder?) (chantier MANDAT-AUTONOMIE, vague 9, tranche x-b4 ; UC-03, UC-42 ; D-288) | **Rejeu du diagnostic des pièces sur l'espace ouvert.** backup.diagnoseDocuments rejoue, en lecture seule, le diagnostic de x-b1 sur les pièces rangées dans le dossier partagé rattaché (folder reachable), dit seulement « injoignable » sinon (folder unreachable, documents null), ou « aucun dossier » (none) ; exige le droit de sauvegarder l'espace ; opération longue du genre inspect. requestFrom : création de la plus récente pièce introuvable ou d'un autre contenu (date de la sauvegarde du partage à demander). stationFolder : restauration « même PC » d'une sauvegarde qui contient ses documents. | Additif. Champs facultatifs. Pas de migration |`

## Règles (une seule implémentation chacune)

- Calcul : `diagnoseSharedDocuments` (x-b1), réutilisé sans copie. Rejeu : `replayDocumentsDiagnostic` (même fichier).
- Pièces du partage : `sharedFolderPieces` (même règle que la liste notée par `createArchive` ; voir passage 3).
- Racine joignable : `folderReadable` (une seule fonction, pour la restauration et le rejeu).
- Date : calculée dans la boucle du diagnostic, sur toutes les pièces (pas seulement les 50 lignes) ; `created_at` lu à part, sans
  échec si la colonne manque.
- Rattachement : remplacé le temps du calcul seulement s'il diffère (restauration) ; sur l'espace ouvert il n'est jamais touché ; un
  dossier changé pendant le rejeu donne `CONFLICT`.
- Gestionnaire : `ctx.requireSession()`, `checkAccess('backup.create')` (comme `backup.cancel`), `ops.run('inspect', …)`, espace
  fermé ou changé : `CONFLICT`.
- `workspace/manager.ts` : **non modifié**. L'avis « même PC » suit exactement ce que fait l'ouverture (l. 284-291 : le dossier réglé du
  poste est rattaché) ; changer l'ouverture changerait en silence le comportement des espaces existants.

## Fichiers modifiés

- `src/backend/workspace/shared-documents-diagnostic.ts`
- `src/backend/modules/backup/index.ts` (gestionnaire `backup.diagnoseDocuments` ; `backup.restore`, champ `stationFolder`)
- `src/core/contracts/api/backup.ts` (ajout seul)
- `src/renderer/features/backup/RestoreDiagnostic.tsx` (carte, vue du rejeu, phrases)
- `src/renderer/features/backup/BackupPage.tsx` (un import et une insertion)
- `docs/guide/02-espace-sauvegarde.md` (§ Restaurer)
- Essais neufs : `tests/unit/mandat-x-b4-rejeu.test.ts`, `tests/integration/mandat-x-b4-rejeu.test.ts`,
  `tests/unit-web/mandat-x-b4-ecran.test.ts`, `tests/e2e/mandat-x-b4-rejeu-diagnostic.spec.ts` ; cette note.
- `RestoreBackupDialog.tsx` : non modifié (l'avis passe par `RestoreDiagnostic`). Aucune feuille de style ajoutée ni modifiée.

## Vérifications exécutées (Linux)

Préparation : COMMUN § 6, plus le complément de la coordination (WASM du lecteur ONE ; `bubblewrap` installé après un premier
`apt-get` sans index, puis réinstallé). Historique complet ; `git cat-file -e 990da057^{commit}` réussit.

| Commande | Résultat |
|---|---|
| Essais neufs sur la base (tête = base + fichiers d'essai seuls) | **rouges** : 19 sur 22 ; les 3 verts sont des non-régressions (pas d'avis sur poste neuf, pas d'avis sans le champ, appel sans espace refusé) |
| `npx vitest run` des trois fichiers neufs (tête) | 25 sur 25 (unitaire 10, intégration 7, écran 8) ; avec les trois fichiers de x-b1 : 60 sur 60 |
| Voisins `mandat-x-b1*`, `mandat-x-b4*`, `mandat-s36a*`, `backup*`, `restore*`, `sav-*` (premier passage) | intégration 35 fichiers, 423 ; écran 12 fichiers, 94 ; unitaire 14 fichiers, 251 : tous verts |
| `npx vitest run tests/unit/` (au commit `395e29a3f`) | 792 fichiers verts, 4 rouges, 2 ignorés ; 11 697 passés, 5 rouges. 3 rouges viennent du catalogue (passage 1) : `equipe-droits-g0-contrat` (« aucune règle par défaut »), `equipe-droits-s2b-totaux` (2 essais). 2 rouges `formats-*` venaient de `bubblewrap` absent : installé, rejoués seuls, 44 verts sur 45 (1 ignoré) |
| `npx vitest run tests/unit-web/` (au commit `395e29a3f`) | 529 fichiers ; 5 343 passés |
| `npx vitest run tests/integration/` (tête) | **non joué en entier** : lancé en tâche de fond, arrêté par la limite de 30 min de la session avant la fin, sans résultat lisible. Seuls les voisins d'intégration ci-dessus sont prouvés verts ; la coordination rejoue la suite à l'intégration |
| e2e `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs …` : le mien et `mandat-x-b1-pv-vise-restaure`, `w3-4-a-sauvegarde-restauration`, `w3-4-a2-restauration-refus`, `sav-1b-sauvegarde-chiffree`, `sav-6b-dossier-synchronise`, `sauvegarde-programmee`, `mandat-s36a1-dossier-projet`, `mandat-s36a2-dossier-relu`, `export-au-choix`, `equipe-droits-3a-droits-ecran` | 13 sur 13 (1,4 min) ; après la reprise de relecture, nouvelle construction, le mien, x-b1, w3-4-a, equipe-droits-3a : 4 sur 4 |
| `npm run typecheck` | conforme |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | valide (sans le dossier `test-results` laissé par les e2e ; avec lui, il signale des captures « plus produites », sans rapport) |

## Mutations

Une à la fois, source remise depuis le commit (`git checkout HEAD -- <fichier>`), état propre après chacune. Essais : unitaire, intégration
et écran de x-b4.

| Mutation | Rouges |
|---|---|
| M1. Une pièce non vérifiée déplace la date | 1 |
| M2. Plus ancienne date au lieu de la plus récente | 3 |
| M3. Partage injoignable non distingué | 2 |
| M4. Rattachement toujours remplacé pendant le calcul | 0 à la première passe ; essai ajouté (dossier changé pendant le rejeu) : 1 |
| M5. Modèles oubliés dans les pièces du partage | 3 |
| M6. Droit non contrôlé par le gestionnaire | 0 à la première passe (le répartiteur refusait déjà l'Observateur) ; essai ajouté (rôle qui n'a que la méthode nommée) : 1 |
| M7. Avis « même PC » jamais donné | 1 |
| M8. Annulation ignorée | 1 |
| M9. Vue : garde `folder === 'unreachable'` retirée | 0 : **équivalente** (`documents` est `null` exactement dans ce cas) |
| M10. Date non affichée | 1 |
| M11. Contrôle « espace fermé » retiré de la boucle | 0 : le contrôle après le calcul refuse encore (`CONFLICT`) ; celui de la boucle ne fait qu'arrêter plus tôt. Non éprouvé séparément |
| M12. Racine en lien cassé jugée joignable | 1 |
| M13. Dossier changé pendant le rejeu non détecté | 1 |

## Reprise après relecture indépendante

Un agent en lecture seule a relu le diff, la consigne et COMMUN, sans mes conclusions.

- **Grave G1, catalogue.** `backup.diagnoseDocuments` est sous la règle par défaut : trois essais existants rougissent, un rôle qui a le
  droit de sauvegarder par le groupe `backup` (sans la méthode nommée) est refusé par le répartiteur, l'écran des droits montrerait le nom
  brut. `catalog.ts` n'est pas attribué : **passage 1** ci-dessous. Le refus d'un compte sans droit de sauvegarde, lui, est garanti dans
  les deux états du catalogue (gestionnaire).
- **Corrigé (M1).** Espace fermé ou autre espace ouvert pendant le rejeu : `CONFLICT`, plus de diagnostic rendu pour un espace fermé.
  Essai d'intégration.
- **Corrigé (M2).** Dossier changé pendant le rejeu : `CONFLICT` (le résultat aurait mêlé deux dossiers). Essai unitaire.
- **Corrigé (M3).** « Chaque pièce » → « chaque pièce rangée dans le dossier partagé » (carte et guide).
- **Corrigé (m1).** Racine en lien cassé, jonction vers un partage absent ou fichier : injoignable. Essai unitaire ; effet sur la
  restauration écrit à « Changements visibles ».
- **Corrigé (m2, m3).** Essai « même PC » précis (`present: 2`) ; appel sans espace : code `WORKSPACE_NOT_OPEN`.
- **Corrigé (m4, en partie).** Titre du bloc dans le rejeu : « Résultat du diagnostic ». Les deux conduites (« Demandez au responsable du
  dossier partagé… », puis « Demandez à la DSI… depuis une sauvegarde faite après le … ») restent toutes deux : la première vient de
  x-b1 et ses essais la figent ; la seconde la précise.
- **Corrigé (m6).** Minute arrondie au-dessus. Essai d'écran.
- **Non retenu (m5).** Résultat resté à l'écran après un changement d'espace : la page Sauvegarde est remontée à l'ouverture d'un autre
  espace dans le parcours e2e ; non éprouvé ailleurs, écrit en limite.
- **m7.** Cette note.

## Choix de la session, à confirmer

a. **Droit exigé : sauvegarder l'espace (`backup.create`)**, comme l'annulation d'un passage programmé ; nature proposée `admin`, groupe
   `backup`. La consigne dit « compte sans droit de sauvegarde ». Autre lecture possible : le droit de restaurer.
b. **Date à demander = création de la plus récente pièce introuvable ou d'un autre contenu**, affichée à la minute supérieure ; les
   pièces non vérifiées ne comptent pas. Pas de borne par la date de la sauvegarde de l'espace (une pièce de la base est toujours plus
   ancienne qu'elle).
c. **Pièces « d'un autre contenu » incluses** dans la date : une sauvegarde du partage postérieure à leur création peut rendre la bonne
   version, sans certitude si le fichier a été remplacé plus tard.
d. **Même PC : avis seulement**, pas de changement de l'ouverture (`manager.ts` non touché).
e. **Rejeu sur l'espace ouvert, aucun dossier réglé** : la carte répond « toutes ses pièces sont dans l'espace », sans les relire (leur
   présence est déjà exigée à l'ouverture).
f. **Rejeu non inscrit au Journal** (lecture seule, comme `backup.inspect`).

## Passages demandés à la coordination

1. **Fait en relance 1** (ligne attribuée par la coordination) ; reste seulement le recalage des totaux, voir « Relance 1 ».
   Texte d'origine : **`src/core/access/catalog.ts`**, section « Sauvegardes », après `'backup.freshness'` :
   `'backup.diagnoseDocuments': a('Rejouer le diagnostic des pièces des documents', 'backup'),`
   avec le commentaire `// Mandat D-288, x-b4 (EXT-B4 sans Q9) : lecture seule des pièces du partage, droit de sauvegarde (contrôlé aussi par le gestionnaire).`
   Puis recaler `tests/unit/equipe-droits-s2b-totaux.test.ts` : `TOTAL` 691, « hors rubriques (administration) » 119 (ligne de
   commentaire « vague 9 : x-b4 `backup.diagnoseDocuments` (administration) »). `equipe-droits-g0-contrat` redevient vert sans autre
   changement. Rien à ajouter dans `domains.ts`, `profiles.ts` ni `recovery-fields.ts` (relecture : `backup.*` est une méthode du poste).
   Raison : la méthode ne doit pas rester sous la règle par défaut. Non vérifié ici (fichiers non attribués).
2. **`docs/CONTRACTS.md` § 8** : poser la ligne de « Contrat et migration ».
3. **Facultatif, CH-12** : `createArchive` (`src/backend/modules/backup/archive.ts`, vers l. 384) calcule la liste des pièces du partage
   en ligne ; elle pourrait appeler `sharedFolderPieces(marking)` (même règle) après le rattachement. Non fait : fichier non attribué ; les
   deux règles sont identiques aujourd'hui.
4. **Registre CH-375** : inscrire comme tenus par x-b4 : `replayDocumentsDiagnostic`, `sharedFolderPieces`, `folderReadable`
   (`shared-documents-diagnostic.ts`) ; `DocumentsReplayCard`, `DocumentsReplayView` (`RestoreDiagnostic.tsx`) ; le gestionnaire
   `backup.diagnoseDocuments`.

## Phrases du guide pour la coordination

Aucune : seul le guide 02 (§ Restaurer) était attribué, modifié directement.

## Questions pour le propriétaire

Aucune nouvelle. Q9 reste ouverte (restaurer sans partage, archive autonome).

## Limites

- **Q12** : aucun poste Windows, aucun vrai partage SMB, aucun fichier Office réel. Le partage est un dossier local ; l'injoignabilité
  est simulée par un renommage, un lien cassé ou un fichier.
- La date à demander suppose que la DSI garde des sauvegardes datées et que les fichiers n'ont pas été remplacés après leur création.
  Project OS ne connaît pas la politique de sauvegarde du partage.
- L'annulation agit entre deux pièces ; une grosse pièce se lit jusqu'au bout (comme x-b1).
- Le dossier changé ou l'espace fermé pendant le rejeu sont refusés ; un résultat affiché reste à l'écran jusqu'au rejeu suivant.
- `documents.setFolder` n'est pas bloqué pendant le rejeu : le rejeu est alors refusé (`CONFLICT`) et se rejoue.
- Accès limité : essayé seulement comme espace d'équipe simulé (D-291 Q25).

## Commits

- `f9d511505b3353161222bce22946a6f75e1c9915` : contrat, calcul, gestionnaire, écran, guide, essais.
- `395e29a3fd6fc3d200ef60fadd47077c04d4c980` : essais rendus observables par les mutations M4 et M6.
- `a210d930638d7fba7253687156859047d9bfa50a` : reprise de la relecture indépendante.
- Commit de cette note : hash de la tête donné dans le message de fin du fil.

## Relance 1 (moment C de la coordination)

Demande reçue dans le fil d'orchestration (« prête avec corrections », aucun bloquant). Point de départ : `3df7b84f3`.

1. **Catalogue.** Fait : `'backup.diagnoseDocuments': a('Rejouer le diagnostic des pièces des documents', 'backup')` après
   `'backup.freshness'` dans `src/core/access/catalog.ts`. `equipe-droits-g0-contrat` redevient vert sans autre changement (la liste
   « par défaut » reste vide). **Non recalé, comme demandé** : `equipe-droits-s2b-totaux`. **Delta de x-b4** : `TOTAL` +1 (690 → 691) et
   « hors rubriques (administration) » +1 (118 → 119) ; « à confirmer » inchangé (17). Constaté : l'essai rougit sur ces deux valeurs
   seulement. Essai d'intégration neuf : un rôle qui tient le groupe `backup` (sans la méthode nommée) rejoue le diagnostic.
2. **Carte sous deux droits.** Fait : `useBackupAccess` accepte `backup.diagnoseDocuments` (`common.tsx`) ; la carte n'est montrée
   qu'avec `backup.create` **et** `backup.diagnoseDocuments` (`BackupPage.tsx`). Non éprouvé par une mutation : aucun essai d'écran ne
   rend la page entière avec deux droits distincts ; l'e2e `equipe-droits-3a-droits-ecran` reste vert.
3. **Date, condition nécessaire.** Fait. Contrat : « ne peut pas être plus ancienne que cette date ; une plus récente ne garantit pas
   de les contenir intactes ». Écran : « … c'est la date de création de la plus récente de ces pièces, arrondie à la minute suivante.
   Une sauvegarde plus ancienne ne peut pas toutes les contenir. » Essai d'écran.
4. **Maximum par l'instant.** Fait : `Date.parse`, date illisible ignorée. Essai unitaire avec `2026-12-04T15:05:00+02:00` (= 13:05Z)
   contre `2026-12-04T13:30:00.000Z` (le texte classerait le premier après) et une date illisible. La valeur rendue garde le texte
   enregistré.
5. **Texte de la carte.** Fait : « compare de nouveau chaque pièce rangée dans le dossier partagé à son empreinte enregistrée ».
6. **Guide 02.** Paragraphes « Date de la sauvegarde du partage à demander » et « Rejouer le diagnostic des pièces » rejustifiés et
   alignés sur les points 2, 3 et 5.
7. **Relevé du partage avec sa racine.** Fait (date de modification de la racine). Constat : juste après les gestes de la DSI
   (renommage, retrait, réécriture), la date de la racine bouge encore pendant quelques centaines de millisecondes **sans rejeu**
   (sonde jetable : relevé stable après 1,5 s d'attente, avant comme après le rejeu). Le relevé « avant » attend donc que le partage soit
   au repos (deux relevés égaux à 300 ms, 10 s au plus) ; le relevé « après » est immédiat. L'essai unitaire, sans contrôle du dossier à
   l'ouverture, prouve aussi la lecture seule. Cause exacte du mouvement non établie (hypothèse : contrôle du dossier lancé par
   l'ouverture et non attendu, `checkFolderAtOpen`).

Mutations de la relance (une à la fois, source remise depuis le commit) :

| Mutation | Rouges |
|---|---|
| R1. Maximum par le texte | 1 |
| R2. Date illisible retenue | 1 |
| R3. Entrée du catalogue retirée | 2 (`equipe-droits-g0-contrat`, intégration « groupe backup ») |
| R4. Phrase de condition nécessaire retirée | 1 |

Vérifications de la relance (Linux, historique complet ; l'environnement a redémarré pendant la relance, sans perte de fichiers) :

| Commande | Résultat |
|---|---|
| Essais x-b4 (unitaire, intégration, écran) | 26 sur 26 ; intégration rejouée 3 fois : verte |
| Voisins `mandat-x-b1*`, `mandat-x-b4*`, `backup*`, `equipe-droits-g0*` | intégration 17 fichiers, 250 ; écran 5 fichiers, 26 ; unitaire 9 fichiers, 225 : tous verts |
| `equipe-droits-s2b-totaux` | 1 rouge attendu (delta ci-dessus), recalé par la coordination |
| `npm run typecheck` | conforme |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. » |
| `npm run lint:overlaps` | « aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | valide |
| `node scripts/build.mjs`, puis e2e `mandat-x-b4-rejeu-diagnostic`, `mandat-x-b1-pv-vise-restaure`, `equipe-droits-3a-droits-ecran` | 3 sur 3 |

Observation pour la coordination (CH-12, facultatif) : `countInFolder` (`src/backend/modules/documents/folder.ts`, vers l. 139) applique
la même règle que `sharedFolderPieces` ; elle pourrait l'appeler. Zone SD, non touchée.

Commit de la relance : `9796479d81b191db3468a7c0111e2353e90a116b` (code et essais) ; puis cette section (hash de la tête dans le message de fin).
