# Livraison x-b1 — restaurer et savoir ce qui manque : diagnostic des pièces du dossier partagé, PV visé rouvert après restauration (mandat D-288, vague 6)

- Branche `claude/mandat-x-b1`, base `71988ef78e8e39a89adaaefe4d6ea26b84f84088` (branche `claude/mandat-autonomie-cp`), registre CH-344.
- Lignes : **EXT-B1** (diagnostic en trois classes), **EXT-B5** (e2e enchaîné « PV visé rouvert après restauration »),
  **EXT-B6** (guide 02, § Restaurer), **EXT-B4** (étude seulement, ci-dessous).
- Décisions respectées : D-288, D-289 Q4 (poste seul, sans serveur ni comptes), D-44 (copie refusée avec des documents dans le
  dossier partagé), D-33 (poste neuf : dossier indiqué à la restauration). Q9 n'est pas touchée : le refus « partage injoignable » du
  dossier proposé ne change pas.
- Données fictives (Claire, Marie Martin, « Interventions réseau », « École des Tilleuls »).
- **Statut : livré sur la branche, non intégré.** « Terminé » attend l'intégration et la vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Après la perte de son poste, Claire restaure la sauvegarde chiffrée sur un PC neuf et indique le dossier partagé. L'écran « Espace
restauré » lui dit combien de pièces viennent de la sauvegarde, combien sont présentes et intactes dans le dossier partagé, et lesquelles
manquent ou diffèrent (projet, document, version, état), sans ouvrir l'explorateur de fichiers.

## Lignes couvertes et preuves

| Ligne | Preuve |
|---|---|
| EXT-B1, trois classes, trois états (`missing`, `altered`, `unverified`) | unitaire `tests/unit/mandat-x-b1-diagnostic.test.ts` (12) ; intégration `tests/integration/mandat-x-b1-restauration.test.ts` (14) ; écran `tests/unit-web/mandat-x-b1-ecran.test.ts` (9) |
| EXT-B1, borne 50 et total, tri, libellés sans chemin ni identifiant | unitaire ; intégration (52 pièces manquantes) ; écran (« … et 13 autres », « … et 1 autre ») |
| EXT-B1, annulation pendant le diagnostic : rien ne reste | intégration (phase « Contrôle des pièces du dossier partagé » observée, puis `CANCELLED`, ni cible ni dossier parent créé ni préparation laissée, aucun réglage écrit) |
| EXT-B1, non-régressions : copie refusée, dossier proposé injoignable refusé | intégration (rien de créé) ; e2e (« Comme copie » désactivé) |
| EXT-B5, PV visé rouvert après restauration | e2e `tests/e2e/mandat-x-b1-pv-vise-restaure.spec.ts`, sur l'application construite : PV **généré** depuis un modèle publié puis régénéré en v2, visé « Favorable » ; sauvegarde chiffrée ; plan de câblage retiré du partage ; poste neuf (mot de passe, « À l'identique », dossier choisi) ; écran : 0 / 3 / 1 et la ligne « École des Tilleuls — Plan de câblage (N-2), version 1 : introuvable » ; liste nommée et focalisable ; PV relu dans Project OS (contenu de la version 2, « Version 2 », visa de Marie Martin « Favorable » sur la version 2, source) ; application relancée : l'espace se rouvre, PV et visa présents ; partage renommé : « Le fichier de la version 2 est introuvable dans le dossier des documents, qui est injoignable » ; rétabli : relu |
| EXT-B5, « compte limité » | **non couvert** : hors V1 (D-291 Q25, pas de comptes) |
| EXT-B6 | `docs/guide/02-espace-sauvegarde.md`, § Restaurer seulement |
| EXT-B4 | étude ci-dessous, aucun code |

**Historique du visa.** Une restauration à l'identique n'écrit rien au Journal (seule la copie y est inscrite). L'e2e vérifie que le
circuit (« Circuit ouvert — 1 visa sur 1 · version 2 ») et la ligne du visa reçu, avec son auteur et sa source, sont retrouvés après
restauration et après relance.

## Changements visibles

- Écran « Espace restauré » : sous le résumé, un bloc « Pièces des documents ».
  - Les trois lignes : « N pièces restaurées depuis la sauvegarde », « N pièces présentes dans le dossier partagé », « N pièces
    manquantes ou différentes ». Les deux dernières n'apparaissent que si la sauvegarde range des pièces dans le dossier partagé.
  - La liste : « Pièces manquantes ou différentes », lisible au clavier, 50 lignes au plus, puis « … et N autres ».
  - La conduite à tenir : demander au responsable du dossier partagé de restaurer ces pièces.
- Pendant la restauration, une phase nouvelle de la barre existante : « Contrôle des pièces du dossier partagé », en octets lus sur
  octets attendus, annulable.
- Un résultat sans le champ (ancien producteur) garde l'écran d'avant : essai d'écran.
- Les projets existants ne changent pas : rien n'est écrit, aucun refus nouveau. La restauration lit en plus, une fois, chaque pièce du
  partage (durée proportionnelle à la taille des pièces).

## Contrat et migration

- `src/core/contracts/api/backup.ts`, **ajout seul** : types `SharedDocumentState`, `SharedDocumentProblem`,
  `RestoredDocumentsDiagnostic` ; champ facultatif `RestoreResult.documents?`. Aucune méthode nouvelle, aucun droit nouveau
  (`backup.restore` garde sa ligne du catalogue), format de sauvegarde inchangé.
- **Aucune migration.**
- Ligne proposée pour `docs/CONTRACTS.md` § 8 :

  `| 2026-12-09 | src/core/contracts/api/backup.ts (SharedDocumentState, SharedDocumentProblem, RestoredDocumentsDiagnostic, RestoreResult.documents?) (chantier MANDAT-AUTONOMIE, vague 6, tranche x-b1 ; UC-03, UC-42 ; D-288, D-44) | **Diagnostic des pièces à la restauration.** backup.restore rend, quand il le calcule, le nombre de pièces (fichiers des versions de documents et de modèles) restaurées depuis la sauvegarde, présentes dans le « Dossier des documents » partagé avec l'empreinte enregistrée, et manquantes ou différentes (missing, altered, unverified), avec une liste d'au plus 50 lignes lisibles (projet, référence, titre, version, état ; jamais de chemin) et son total. Informatif : ne refuse rien. | Additif. Champ facultatif ; absent, l'écran reste celui d'avant. Pas de migration |`

## Règles (une seule implémentation chacune)

- **Pièces** : `requiredFiles` (tables `document_versions`, `document_template_versions`), sans copie.
- **Pièce exclue de la sauvegarde** : `excludedDocuments` (`archive.ts`, rendue exportée, rien d'autre ne change).
- **Chemin d'une pièce** : `resolveDocumentPath` (fonction unique), après `attachDocumentsFolder(db, dossier)` ; le rattachement
  d'avant est remis à la fin (relance 1, R1).
- **État d'une pièce** (relance 1, R1, R4, R5) :
  - dossiers en chemin par `lstatOrNull` : `null` → « introuvable » ; exception → « non vérifiée » ; lien ou jonction → « non vérifiée » ;
  - la pièce par `fileStateOf` (taille comprise) : `missing` → « introuvable » ; `inaccessible` (lien, pas un fichier, accès refusé) →
    « non vérifiée » ; `modified` (autre taille) → « autre contenu », sans lire le fichier ; `available` → empreinte.
  - `folderHoldsDocument` n'est plus appelée : elle ne rend qu'un booléen, et ce classement le remplace.
- **Empreinte** : `sha256File` (lecture en flux, fichier entier), seulement à taille égale.
- **Calcul** : `src/backend/workspace/shared-documents-diagnostic.ts` (neuf). Il n'importe aucun module (`src/backend/modules/**`),
  ni directement ni par `station-folder.ts` (plus importé depuis la relance 1). `lint:boundaries` est conforme.
- **Pause** : la boucle rend la main toutes les 16 pièces par `pause`, que `archive.ts` fournit (`yieldToLoop`).
- **Place dans `restoreArchive`** : après la vérification, la garde de la copie et `makeCopy`, **avant** le manifeste de l'espace et le
  renommage final. La base de la préparation est ouverte en lecture et fermée avant les renommages. Une annulation ou un échec passe
  par le nettoyage existant.

## Fichiers modifiés

- `src/core/contracts/api/backup.ts` (ajout seul).
- `src/backend/modules/backup/index.ts` (`backup.restore`, ligne du résultat seulement).
- `src/backend/modules/backup/archive.ts` (`RestoredArchive`, `restoreArchive`, `export` de `excludedDocuments`, deux imports).
- `src/backend/workspace/shared-documents-diagnostic.ts` (neuf).
- `src/renderer/features/backup/RestoreBackupDialog.tsx` : le corps de l'écran « Espace restauré » est extrait dans
  `RestoredWorkspace`, rendu à l'identique, pour l'essai d'écran ; s'y ajoute le diagnostic.
- `src/renderer/features/backup/RestoreDiagnostic.tsx` (neuf).
- `src/renderer/features/backup/restore-diagnostic.css` (neuf : `backup.css` n'est pas touché, garde UI-SOMBRE).
- `docs/guide/02-espace-sauvegarde.md` (§ Restaurer seulement ; tableau des états et images inchangés).
- Essais neufs : les quatre fichiers `mandat-x-b1-*` ; cette note.

## Vérifications exécutées (Linux)

Historique complet : `git fetch --unshallow origin` ; `git cat-file -e 990da057^{commit}` réussit.

| Commande | Résultat |
|---|---|
| Essais neufs sur la base (worktree de `71988ef7`, seuls les fichiers d'essai copiés) | **rouges** : unitaire et écran, module absent ; intégration 8 rouges sur 10 (les 2 verts sont les non-régressions copie et partage injoignable) |
| `npx vitest run` des trois fichiers neufs (tête) | 28 sur 28 |
| e2e `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-x-b1-pv-vise-restaure.spec.ts --trace off` | 1 sur 1 (13 s) |
| `npm run typecheck` | conforme |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | 3 erreurs, toutes dans `04-projets-vues.md` ; sortie identique sur la base (préexistantes, hors tranche) |
| `npx vitest run tests/unit/` | 771 fichiers verts, 2 ignorés ; 11 414 essais passés, 49 ignorés. Un premier passage avait 2 rouges : c'étaient mes essais neufs, lus pendant que je mutais la source en parallèle ; rejoué sans rien toucher, vert |
| `npx vitest run tests/unit-web/` | 506 fichiers ; 5 090 essais passés |
| `npx vitest run tests/integration/` | 1 066 fichiers verts, 4 ignorés ; 10 284 passés, 2 échecs attendus (`expected fail`), 81 ignorés ; aucun échec |
| e2e après une nouvelle construction : le mien ; `documents-dossier-poste-neuf`, `documents-dossier-accueil`, `documents-dossier-partage` ; `w3-4-a-sauvegarde-restauration`, `w3-4-a2-restauration-refus`, `resilience` ; `sav-6b-dossier-synchronise`, `sav-1b-sauvegarde-chiffree` ; `documents-natif-pv`, `bao21-visa`, `d234-changement-dossier` | 16 sur 16 (1,6 min) |

## Mutations

Une à la fois. L'essai rougit, puis la source est remise (`git status` propre après chacune).

| Mutation | Essais rouges |
|---|---|
| 1. Présence seule, sans empreinte | 3 (unitaire ×2, intégration « panne 2 ») |
| 2. Borne retirée | 2 (unitaire, intégration « borne ») |
| 3. Erreur de lecture propagée | 2 (unitaire, intégration « panne 3 ») |
| 4. Garde de la copie retirée (`archive.ts`) | 1 (intégration « copie ») |
| 5. Diagnostic calculé après le renommage final | 1 (intégration « annulation » : l'espace reste) |
| 6. Écran sans la classe « manquantes ou différentes » | 3 (écran) |
| 7. Chemin interne à la place du libellé | 8 (unitaire ×3, intégration ×5) |
| R1. Toute erreur en chemin vaut « introuvable » | 1 (unitaire, accès refusé) |
| R2. Racine injoignable non détectée | 2 (unitaire, intégration « dossier déjà réglé mais injoignable ») |

## Reprise après relecture indépendante

Un agent en lecture seule a relu le code et la consigne, sans mes conclusions. Aucun constat grave.

- **Corrigé (moyen 1).** Un dossier déjà réglé sur le poste (ancien appel, sans dossier proposé) n'est pas contrôlé avant la
  restauration. Injoignable, il faisait passer toutes les pièces pour « introuvables ».
  - Correction : racine illisible, donc toutes les pièces « non vérifiées » ; la restauration se fait, comme avant.
  - Le guide le dit, et restreint la phrase « restauration refusée » au dossier indiqué à la restauration.
  - Essais : unitaire et intégration.
- **Corrigé (moyen 2).** Un accès refusé sur un dossier en chemin donnait « introuvable ». Il donne maintenant « non vérifiée » ;
  seule une absence prouvée donne « introuvable ». Essai unitaire.
- **Corrigé (mineur 6).** Deux assertions faibles de l'essai d'écran sont rendues précises.
- **Non retenu (mineur 3).** L'annulation agit entre deux pièces, pas au milieu d'une grosse pièce. `sha256File` est en lecture seule
  pour cette tranche ; limite écrite.
- **Non retenu (mineur 4).** Une pièce `absentOk` (espace du point, version d'équipe « sans contenu ») hors de la liste exclue compte
  « restaurée ». C'est la lettre de la consigne, et le cas est hors V1 (pas d'équipe) ; limite écrite.
- **Non retenu (mineur 5).** Empreinte enregistrée `null` comptée présente : le schéma impose `sha256 NOT NULL`, sans effet.
- **Non retenu (mineur 7).** Diagnostic hors de la zone `role="status"` : une liste de 50 lignes lue d'un trait gênerait ; le bloc a un
  titre (`h3`, sous le `h2` du `Modal`) et la liste un nom accessible.
- **Mineur 8.** L'import transitif est écrit plus haut, à « Règles ».

## Relance 1 (moment C de la coordination)

Consigne : `docs/chantiers/mandat-autonomie/consignes/x-b1-relance1.md` (révision `8f686d8fa`). Point de départ : `abfaf5646`.

- **R1, une seule règle.** Fait.
  - Le chemin d'une pièce vient de `resolveDocumentPath`, après `attachDocumentsFolder` ; le rattachement d'avant est remis.
  - L'état d'une pièce : `lstatOrNull` pour les dossiers en chemin, `fileStateOf` pour la pièce. `provesAbsence` et `whyNotHeld` sont
    retirés.
  - `hasTable` et `columnsOf` sont retirés sans être importés (`columnsOf` n'est pas exportée et `integrity.ts` est en lecture seule).
    Les libellés ne sont lus que des tables dont `requiredFiles` a rendu des pièces, où `items`, `projects` et
    `document_templates.name` existent toujours (voir « Passages »).
  - Point d'injection des essais : `lstatPath` est retiré ; l'accès refusé est simulé sur `node:fs`.
  - Mutation « rattachement d'avant non remis » : aucun essai ne rougit. La base de la préparation est fermée juste après le calcul,
    donc l'effet n'est pas observable. Non éprouvé, écrit ici.
- **R2, consigne juste pour « non vérifiée ».** Fait.
  - Écran : `diagnosticAdvice` rend « Rétablissez l’accès au dossier partagé : les pièces non vérifiées n’ont pas pu être lues. »,
    la phrase d'avant, ou les deux.
  - Guide 02 mis à jour.
  - Essais : un cas d'écran (dont « même PC, lecteur déconnecté : pas de “Demandez au responsable” ») et un cas d'intégration
    (introuvable et non vérifiée ensemble, deux comptes rendus).
  - Mutation « toujours la phrase de restauration » : 1 rouge.
- **R3, ne pas bloquer le processus principal.** Fait.
  - `DiagnosticControl.pause` est appelée toutes les 16 pièces (`DIAGNOSTIC_PAUSE_EVERY`) ; `archive.ts` passe `yieldToLoop`.
  - Unitaire : une annulation posée pendant la première pause est vue à la pièce suivante.
  - Intégration : 60 pièces introuvables ; l'annulation est confiée à la boucle d'événements (`setImmediate`) et arrête le contrôle
    avant sa fin (`CANCELLED`, rien créé).
  - Mutation « `pause` non passée » : 1 rouge (59 pièces examinées après la demande, contre moins de 59 attendues). La première
    version de l'essai ne rougissait pas ; elle a été corrigée.
- **R4, la taille d'abord.** Fait, par `fileStateOf` : une autre taille donne « autre contenu » sans lire le fichier.
  - Essais : un cas d'intégration (pièce d'une autre taille jamais lue, l'autre si), plus un unitaire (même taille, l'empreinte
    tranche).
  - La limite « progression pièce par pièce » est écrite.
  - Mutation « taille ignorée » : 2 rouges.
- **R5, lien ou objet qui n'est pas un fichier.** Fait : un lien ou une jonction en chemin, ou une pièce qui est un lien ou autre
  chose qu'un fichier, donne « non vérifiée ». Choix i, à confirmer.
  - Essai unitaire avec de vrais liens symboliques.
  - Mutations « lien en chemin vaut introuvable » et « inaccessible vaut introuvable » : 1 rouge chacune.
- **R6, e2e.** Fait.
  - Le badge « joignable » est visé par son texte exact, et « dossier injoignable » est absent.
  - Le PV est **généré** depuis un modèle publié (chemin de `documents-dossier-poste-neuf`), puis régénéré en version 2 après
    l'inscription de la décision dans le projet. Le visa « Favorable » est inscrit sur la version 2 par la fiche, comme avant.
  - L'écran dit 0 / 3 / 1 : le modèle est aussi une pièce du partage.
- **R7, note.** Fait.
  - Étude EXT-B4 : les brouillons de modèle ne sont pas immuables, et leurs effets sur « toutes présentes » sont dits ; la date se
    calcule à la restauration, sans toucher au manifeste.
  - Sections « Passages demandés à la coordination » (CONTRACTS § 8, registre CH-344) et « Points ouverts, hors tranche » (même PC,
    sauvegarde sans liste exclue).
  - Phrase du guide sur le dossier déjà réglé mais injoignable : **gardée**. Elle décrit le comportement d'aujourd'hui, vérifié par
    l'essai d'intégration, et ne promet rien d'autre ; le dossier indiqué à la restauration reste refusé (Q9 inchangée).
- **R8, détails.** Fait.
  - `index.ts` : `documents: r.documents` (toujours défini par `restoreArchive`) ; le champ reste facultatif dans le contrat pour un
    ancien producteur.
  - `listId` retiré.
  - Repli « Modèle sans titre ».
  - Coupure de ligne du guide supprimée.

Vérifications de la relance (Linux, historique complet, `990da057` présent) :

| Commande | Résultat |
|---|---|
| `npx vitest run tests/unit/` | 771 fichiers verts, 2 ignorés ; 11 417 essais passés, 49 ignorés |
| `npx vitest run tests/unit-web/` | 506 fichiers ; 5 091 passés |
| `npx vitest run tests/integration/` | 1 066 fichiers verts, 4 ignorés ; 10 287 passés, 2 échecs attendus, 81 ignorés ; aucun échec |
| `node scripts/build.mjs`, puis les 12 e2e (le mien et les 11 voisins du § 5) | 16 sur 16 (1,6 min) |
| `npm run typecheck` | conforme (code de sortie 0) |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` | « Verdict : aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | 3 erreurs, toutes dans `04-projets-vues.md`, identiques à la base. Ce relevé est fait sans le dossier `test-results/screens` qu'ont laissé mes e2e ; avec lui, le vérificateur ajoute des captures « plus produites », sans rapport avec la tranche |

## Choix de la session, à confirmer

a. **Diagnostic informatif seulement** (lecture de la coordination) : il ne refuse rien et ne change rien à ce qui est restauré.
b. **Copie toujours refusée** avec des documents dans le dossier partagé (D-44), avant comme après.
c. **Empreinte complète** : chaque pièce du partage de la taille enregistrée est lue en entier ; une autre taille vaut « autre
   contenu » sans lecture (relance 1, R4). Progression en octets, pièce par pièce ; annulation possible entre deux pièces.
d. **Lecture impossible = « non vérifiée »**, jamais un échec. Cela vaut aussi pour un dossier déjà réglé mais injoignable : la
   restauration se fait, comme avant cette tranche, et toutes ses pièces sont « non vérifiées ».
e. **Liste bornée à 50 lignes**, triée par projet, référence, titre, version, avec les modèles (portée espace) en dernier, sous la forme
   « Modèle « Nom », version N ».
f. **Aucune nouvelle exécution après coup** : le diagnostic n'est ni gardé ni rejoué (Q9, tranche X-B2).
g. **Lignes 2 et 3 masquées** quand la sauvegarde contient tous ses documents : « 0 pièce présente dans le dossier partagé » n'aurait
   pas de sens pour un espace sans dossier partagé.
h. **Forme de la ligne** : « Projet — Titre (Référence), version N : état ». La référence est ajoutée entre parenthèses à l'exemple de
   la consigne, pour distinguer deux documents de même titre.
i. **Lien ou jonction** sur le chemin d'une pièce, ou pièce qui est un lien : « non vérifiée » (un fichier existe peut-être derrière ;
   Project OS ne suit jamais un lien). Relance 1, R5.
j. **Conduite à l'écran selon l'état** (relance 1, R2) : « non vérifiée », rétablir l'accès au dossier partagé ; « introuvable » ou
   « autre contenu », demander la restauration au responsable du partage ; les deux phrases si les deux sortes sont présentes.

## Étude EXT-B4 — restauration du partage par la DSI à une autre date

**Ce que la sauvegarde garde déjà.**
- Dans l'instantané de la base (clé `documents_hors_sauvegarde`, couverte par l'empreinte du manifeste) : la liste exacte des chemins
  des pièces non incluses.
- Pour chaque version de document ou de modèle : son empreinte SHA-256 et sa taille. Les versions de documents et les versions
  **publiées** de modèles sont immuables (déclencheurs). Un **brouillon** de modèle ne l'est pas : `discardTemplateDraft` retire sa
  ligne et son fichier.
- Ces données suffisent à dire, pièce par pièce, si le fichier rendu par la DSI est exactement celui qu'enregistre la base.

**Ce que le diagnostic dit après une restauration du partage à une autre date.**
- Partage restauré **plus ancien** que la sauvegarde de l'espace : les versions créées entre les deux dates sont « introuvables ». Les
  versions plus anciennes sont « présentes » : les versions sont immuables et leurs fichiers ne changent pas.
- Partage **plus récent** : toutes les versions de la sauvegarde sont « présentes ». Les fichiers en plus (versions créées après) sont
  ignorés ; ils ne sont pas des pièces de cet espace restauré.
- Fichier remplacé par une autre version de même nom : « autre contenu que la version enregistrée ».
- Exception : un brouillon de modèle abandonné **après** la sauvegarde de l'espace a perdu son fichier dans le partage, alors que la
  base restaurée le décrit encore. Il est dit « introuvable » même si le partage est complet : « toutes présentes » ne vaut que pour
  les versions immuables.
- Le diagnostic dit donc ce qui manque ; il ne dit pas de quelle date la DSI doit repartir.

**Ce qui manque.**
- **Rejouer le diagnostic plus tard**, après la restauration du partage par la DSI. Aujourd'hui, une pièce absente ne se voit qu'à
  l'ouverture de sa version, ou par le contrôle des fichiers de l'onglet Documents. C'est la tranche X-B2, rattachée à Q9.
- **Accord avec la politique de sauvegarde du partage** : rien dans Project OS ne connaît les dates des sauvegardes de la DSI. Le
  chef de projet ne peut pas demander « la sauvegarde du 4 décembre ou plus récente » sans cette information.
- **Archive autonome** (emporter les pièces du partage dans la sauvegarde) : Q9, décision du propriétaire.

**Recommandation.**
1. D'abord, rejouer le diagnostic à la demande sur un espace ouvert (X-B2). Il réutilise le calcul de cette tranche sans le changer :
   même fichier, entrée = base ouverte, dossier réglé.
2. Ensuite, dire à l'écran la date à partir de laquelle la DSI doit repartir : « demandez une restauration du partage datée du … ou plus
   récente ». Cette date se calcule à la restauration, sans toucher au manifeste : date de création de la version exclue la plus
   récente, lue dans l'instantané (`created_at` des versions), bornée par `manifest.createdAt`.
3. L'archive autonome reste à trancher par le propriétaire (Q9).

## Passages demandés à la coordination

- **`docs/CONTRACTS.md` § 8** : poser la ligne proposée à « Contrat et migration ».
- **Registre CH-344** (`docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`) : inscrire comme tenus par x-b1 :
  - `src/backend/workspace/shared-documents-diagnostic.ts` (neuf : calcul du diagnostic) ;
  - `src/renderer/features/backup/RestoreDiagnostic.tsx` (neuf) et `src/renderer/features/backup/restore-diagnostic.css` (neuf) ;
  - `excludedDocuments` exporté dans `src/backend/modules/backup/archive.ts` ;
  - `RestoredWorkspace`, extrait dans `src/renderer/features/backup/RestoreBackupDialog.tsx` (corps de l'écran « Espace restauré »).
- **Aide commune `columnsOf`** (`src/backend/workspace/integrity.ts:48`, non exportée ; fichier en lecture seule pour x-b1). Le calcul
  ne la recopie plus : il ne lit les libellés que des tables dont `requiredFiles` a rendu des pièces, où `items`, `projects` et
  `document_templates.name` existent toujours. Aucun passage n'est donc nécessaire ; si un futur calcul en a besoin, l'exporter.
- Aucun essai existant n'est devenu faux : les suites complètes et les e2e voisins sont verts (voir « Relance 1 »).
- **Observation, zone SD (interdite).** Partage injoignable, la liste des versions du document affiche « fichier altéré » pour chaque
  version, alors que le fichier est seulement injoignable. Vu dans l'e2e ; non corrigé ici. Fichiers à voir par le responsable SD :
  `src/renderer/features/documents/**` et l'état de version rendu par `documents/service.ts`.

## Points ouverts, hors tranche

- **Même PC, dossier réglé pour cet espace, sauvegarde sans liste exclue.** Le diagnostic dit « N pièces restaurées depuis la
  sauvegarde ». Pourtant, l'ouverture (`workspace/manager.ts`, environ l. 286-292) rattache le dossier réglé, et les pièces sont alors
  lues dans le partage, pas dans l'espace restauré. Vu en relecture par la coordination ; non corrigé ici, comme demandé.

## Phrases du guide pour la coordination

Aucune : seul le guide 02 (§ Restaurer) était attribué, et il est modifié directement.

## Questions pour le propriétaire

Aucune question nouvelle. Q9 reste ouverte : restaurer quand le partage est indisponible, et l'archive autonome.

## Limites

- **Q12** : aucun poste Windows, aucun vrai partage SMB (lecteur `Z:`), aucun fichier Office réel joué. Le partage est un dossier
  local et l'injoignabilité est simulée par un renommage.
- « Non vérifiée » est provoquée par une erreur simulée (EIO à l'empreinte, EACCES à l'examen) : les essais tournent en root, qui lit
  tout.
- La partie « compte limité » de EXT-B5 est hors V1 (D-291 Q25).
- L'annulation est prise en compte entre deux pièces. La progression avance pièce par pièce : une grosse pièce la fige pendant sa
  lecture, et elle se lit jusqu'au bout avant l'arrêt.
- Un brouillon de modèle abandonné après la sauvegarde est dit « introuvable » (voir l'étude EXT-B4).
- Une pièce `absentOk` (espace du point, équipe) est comptée « restaurée » sans être dans l'archive : cas hors V1.

## Commits

- `f39b324172a3889b5ca1039394d7b2b01087ad69` : contrat, calcul, appel dans `restoreArchive`, gestionnaire, écran, essais.
- `de1899cf61a10ec89a285b9d93a2e7451ff810ae` : guide 02, § Restaurer.
- `31f687ad0a4e11bc8e7230d626767b253f28f499` : reprise de la relecture (dossier injoignable, accès refusé, essais d'écran).
- `534bea8041ef68df51d31cf10490d20261878897` : relance 1, code et essais (R1 à R6, R8).
- Commits suivants : note de la relance 1 (R7 et résultats) ; le hash de la tête est donné dans le compte rendu.
- Commits de cette note : brouillon, puis résultats complétés (le hash de la tête est donné dans le compte rendu de la session).
