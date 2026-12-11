# Livraison s06-versions — versions d'un PV importées comme un seul document (mandat D-288, vague 10)

- Branche `claude/project-thread-krntdn` (branche désignée par la session du fil, COMMUN § 6), base
  `d72e199c8efedb4f510ef0b6247fe6b9265a2842` (`claude/mandat-autonomie-cp`). Registre : CH-380. Fil du projet ouvert par la
  coordination (D-292). Ligne couverte : **S06**.
- Décisions appliquées : D-288, D-289 (poste seul, sans serveur), D-291 Q25 (accès limité essayé en espace d'équipe simulé),
  D-305 (LibreOffice pour les fichiers reçus). Données fictives (Claire, Marie Martin).
- **Statut : livré sur la branche, non intégré.** « Terminé » attend l'intégration et la vérification sur le produit assemblé par la
  coordination, et deux passages demandés ci-dessous (un essai existant et une liste de classement d'essais).

## Ce que le chef de projet peut faire

Quand Claire importe un dossier qui contient `PV recette v1.docx`, `PV recette v2.docx` et `PV recette final.docx`, l'écran les
propose comme les trois versions d'un seul document « PV recette », dans l'ordre, et signale qu'une v2 est plus ancienne que la v1.
Elle peut monter, descendre ou séparer un fichier avant d'importer, puis annuler tout le lot depuis la liste des imports.

## Lignes couvertes et preuves

| Ligne | Ce qui est couvert | Preuve |
|---|---|---|
| S06, regroupement | même nom à la marque près (casse et accents ignorés), même extension ; marques `v1`, `V2`, `ver 2`, `version 3`, `v1.2`, `(v2)`, `final`, `finale`, `définitif`, `VF` ; aucun groupe pour une autre extension, un autre nom, un fichier seul, des fichiers tous sans marque, `.doc` + `.docx`, « … vers 2030 » | unitaire `mandat-s06-versions` (12) |
| S06, ordre | sans marque, puis numéros (v1.2 < v1.10 < v9 < v10), puis finale ; à marque égale, date du fichier, puis nom | unitaire ; intégration ; e2e étape 1 |
| S06, conflit de date et noms ambigus | « … est plus ancien que … » (comparé à la plus récente des versions qui précèdent), fichier sans numéro, même marque ; recalculé sur l'ordre corrigé | unitaire ; intégration ; e2e étape 2 (la remarque disparaît et revient) |
| S06, correction par Claire | Monter, Descendre, Séparer, Rétablir ; un fichier séparé devient un document titré d'après son nom | intégration (2 cas) ; e2e étape 2 |
| S06, import du lot | premier fichier coché = document créé (titre du groupe), suivants = versions 2, 3… (`documents.importVersion`, note « Importé du dossier … : fichier … ») ; lot : `created` puis `updated` (« Version ajoutée ») ; sans groupes transmis, comportement d'avant | intégration ; e2e étape 3 |
| S06, pannes | 1re version en erreur → versions suivantes « ignorées » ; version refusée au milieu → arrêt du groupe ; document du titre du groupe apparu depuis la lecture → groupe non importé, aucun doublon ; titre déjà présent à la lecture → non coché ; 1er fichier décoché → le suivant devient v1 | intégration (5 cas) |
| S06, annulation du lot | lot de documents annulable : documents créés retirés (suppression logique, versions gardées) ; refus si un document a reçu une version depuis (`version concurrente`), a été modifié, si le lot ne prouve pas avoir créé ses documents (provenance), ou en équipe avec un point | intégration (4 cas) ; e2e étapes 4 et 5 |
| `.doc` converti | trois `.doc` réels (LibreOffice) → un document de trois versions `.docx`, chacune garde son original (règle de doc-f, `importVersion` inchangé) | intégration (LibreOffice réel) |
| Accès limité | compte partiel : aucun groupe, aucune référence de document qu'il ne lit pas ; compte sans « Importer une version de document » : groupe refusé avant toute écriture, import possible une fois séparé | intégration (espace d'équipe simulé) |

Non couvert, avec motif :
- Ajouter des versions à un document **qui existait avant l'import** : volontairement exclu (non annulable, risque de fusion avec un
  document que Claire ne voit pas dans le plan). Un groupe de ce titre est montré mais non coché.
- Regrouper à la main deux fichiers que la règle n'a pas proposés (par exemple `.doc` et `.docx`) : pas de bouton « regrouper ».
- Q12 : aucun poste Windows ni fichier Word réel ; les `.doc` sont écrits par LibreOffice.

## Changements visibles (justifiés, testés)

- Écran **Importer des documents existants** : section **Versions d'un même document** (titre et extension du groupe, remarques
  en bandeau d'avertissement, liste ordonnée avec Monter, Descendre, Séparer, et **Rétablir les groupes proposés**) ; colonne
  « Titre proposé » : « Version N de « titre » » ; bouton « Importer N documents et M versions ajoutées » (libellé d'avant quand il
  n'y a pas de version) ; compte rendu « … documents importés, M versions ajoutées, … » (« versions ajoutées » seulement si M > 0).
- Compte rendu d'un lot (`BatchReport.tsx`) : résultat « Version ajoutée » pour une ligne `updated` d'un lot de documents ; compte
  du lot avec les versions ; **« Annuler ce lot… » proposé pour un lot de documents** (fenêtre : « N documents créés par ce lot seront
  supprimés avec leurs versions »), avec les motifs de refus.
- **Projets existants** : un lot de documents enregistré avant cette tranche devient annulable **s'il** prouve avoir créé ses documents
  (chaque ligne « créé » désigne un document de provenance ce lot, une seule fois) et si rien n'a changé depuis ; sinon motif écrit.
  Avant : jamais annulable (« L'annulation d'un import de documents n'est pas prise en charge »). `imports.scanDocuments` ajoute
  `modifiedAt` à chaque fichier et `versionGroups`.

## Règles (une seule implémentation chacune)

- Regroupement, ordre, remarques : `versionMarker`, `groupDocumentVersions`, `versionOrderNotes` (`src/core/imports/plan.ts`, pur) ;
  le service les joue à la lecture du dossier, l'écran rejoue `versionOrderNotes` sur l'ordre corrigé (`groupNotes`).
- Version ajoutée : `documents.importVersion` existant (conversion et original de doc-f compris) ; `documents/service.ts` **non modifié**.
- Annulation : `revert` existant ; ajouts `documentsFromLot`, `versionCount` et motifs dans `lotBlockers` / `rowBlockers`.

## Contrat et migration

- Contrat `src/core/contracts/api/imports.ts`, **ajouts seuls** : issue `updated` dans `imports.recordDocuments.results[].outcome` ;
  `DocumentCandidate.modifiedAt` ; type `DocumentVersionGroup` ; `DocumentScan.versionGroups?` (facultatif : un examen construit ailleurs,
  par exemple `tests/integration/d235-course-droits.test.ts`, reste valide). Les `notes` du contrat sont celles de l'ordre proposé ;
  l'écran les recalcule sur l'ordre choisi.
- Ligne proposée pour `docs/CONTRACTS.md` § 8 : « `imports` (s06-versions, CH-380) : `DocumentScan.versionGroups?` (`DocumentVersionGroup` :
  titre, fichiers dans l'ordre des versions, remarques, document de même titre), `DocumentCandidate.modifiedAt`, issue `updated` de
  `imports.recordDocuments` (version ajoutée au document créé plus haut dans le même lot) — ajouts seuls. »
- **Aucune migration.**

## Fichiers modifiés

`src/core/imports/plan.ts`, `src/core/contracts/api/imports.ts`, `src/backend/modules/imports/service.ts`,
`src/renderer/features/imports/DocumentsImport.tsx` et `src/renderer/features/imports/BatchReport.tsx` (écran du plan d'import et son
compte rendu : voir « choix à confirmer »), `docs/guide/10-import.md`, essais neufs `tests/unit/mandat-s06-versions.test.ts`,
`tests/integration/mandat-s06-versions.test.ts`, `tests/e2e/mandat-s06-versions.spec.ts`, cette note.

## Commandes exécutées et résultats

- Préparation COMMUN § 6 : réussie (`prepare-access.mjs` après un refus HTTP 429, relancé ; Electron au 2e essai). Historique complet
  (`990da057` présent).
- Rouges sur la base : unitaire 12/12 rouges ; intégration 11/11 rouges (contrat seul ajouté).
- `npx vitest run tests/unit/mandat-s06-versions.test.ts tests/integration/mandat-s06-versions.test.ts` : **28/28** (dont le cas LibreOffice réel).
- Voisins : `tests/integration/{imports*,sec-imports*,sec2b*,d235-course*,mandat-doc-f*,mandat-s06*}` : 213 réussis, 25 sautés,
  **1 échec attendu** (`imports.test.ts` « liste un dossier… », `revertible.ok` vaut désormais `true` : passage demandé) ;
  `tests/integration/documents*` : 265/265 ; `tests/unit/{imports*,mandat-s06*}` + `tests/unit-web/{a2-*,bao2*,import-profil*,sm17*,ui-sombre*}` : 897/897.
- `npx vitest run tests/unit/` (avant les corrections de relecture) : 11 811 réussis, 49 sautés, 3 échecs :
  `mandat-s06-versions` (essai modifié pendant la course, vert ensuite), `d228-exigence-composants` (nouvel essai à garde LibreOffice à
  classer : passage demandé), `onglets-projet-garde` (accès direct dans `tests/e2e/mandat-atelier-exigence.spec.ts:106`, fichier de la
  vague 9 que cette tranche ne touche pas : **présent sur la base**, à traiter par la coordination).
- `npm run typecheck` : vert. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : aucun chevauchement.
- e2e (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`) : `mandat-s06-versions` 1/1,
  `sec2b-import-dossier` 2/2, `imports` 5/5, `mandat-doc-f` 1/1 (avant relecture), rejoués après relecture : 1/1, 2/2, 5/5.

## Mutations (une à la fois, essai rougi puis restauré)

M1 ordre numérique ignoré (7 rouges) ; M2 conflit de date non dit (3) ; M3 extension ignorée (1) ; M4 groupe sans marque admis (1) ;
M5 version sans création dans le lot admise (1) ; M6 nombre de versions non comparé à l'annulation (1) ; M7 groupe en échec poursuivi (2) ;
M8 groupe rapproché coché (1) ; M9 lot de documents de nouveau non annulable (2) ; M10 fichiers à motif regroupés (1) ; après relecture :
M11 annulation admise en équipe (1) ; M12 lot non prouvé annulable (1) ; M13 création en double admise (1) ; M14 droit de version non lu (1) ;
M15 titre du groupe non relu (1) ; M16 « vers » reconnu (1). Toutes détectées.

## Relecture indépendante (agent en lecture seule, sans mes conclusions)

Retenus et corrigés : annulation d'un lot de documents en équipe avec un point (divergence des postes) → refusée ; lot sans provenance
prouvée annulable → refusé, création en double refusée ; droit « Importer une version de document » non relu → refus avant écriture et
relu avant chaque version ; titre du groupe apparu depuis la lecture → groupe non importé ; clés React et libellés en double pour deux
groupes de même titre → identifiant stable, extension affichée ; « vers 2030 » pris pour une version → `vers` retiré ; guide précisé ;
titre d'essai corrigé. Non retenus : `modifiedAt` rendu facultatif (toujours fourni par le service, le typage passe) ; focus perdu
quand « Monter » devient désactivé (mineur, noté en limite).

## Commits

- `4fd9e2185752d7e5c13b42f0b6693d971b1b4c3d` — regroupement, ordre, conflit de date, séparation, annulation du lot.
- `7985c5b3ff9df6fad9d54fb5281b2d2ef9f698ad` — corrections de la relecture indépendante.
- Commit de cette note : voir la tête de la branche.

## Relance 1 (relecture de l'orchestration, moment C)

- Guide 10 : cocher quand même un groupe dont le titre existe crée un **nouveau** document de ce titre (aucune version ajoutée à
  l'existant), comme le fait le code.
- `versionOrderNotes` : la remarque d'un fichier sans numéro ne dit plus « placé en premier » (faux après un déplacement) mais
  « vérifiez sa place dans l'ordre des versions ».
- Essai d'intégration « le lot entier s'annule » complété : le document retiré se restaure (`items.restore`) avec ses trois versions
  et sa copie de travail, identique à la version 3 (ce que le guide affirme).
- Vérifié : `npx vitest run tests/unit/mandat-s06-versions.test.ts tests/integration/mandat-s06-versions.test.ts` 28/28 ;
  `npm run typecheck` vert.

## Choix de la session, à confirmer

1. **Annulation d'un lot de documents** : la consigne dit « le lot entier reste annulable comme aujourd'hui », alors qu'à la base un lot
   de documents ne s'annulait pas. Choix : le rendre annulable (documents créés retirés, récupérables dans « Éléments supprimés »),
   avec refus en équipe avec point et pour un lot non prouvé.
2. **Écran du plan d'import** = `DocumentsImport.tsx` **et** `BatchReport.tsx` (le compte rendu et le bouton d'annulation du lot en font
   partie ; aucune autre tranche de la vague 10 ne les touche).
3. Fichier sans marque dans un groupe : placé en premier et signalé. Extensions différentes (`.doc` et `.docx`) : jamais regroupées.
4. Pas de version ajoutée à un document existant avant l'import.
5. Premier fichier d'un groupe décoché : le suivant crée le document (version 1).

## Passages demandés à la coordination

- `tests/integration/imports.test.ts`, essai « liste un dossier, rapproche par titre, enregistre le lot… », ligne 559 : remplacer
  `revertible: { ok: false }` par `revertible: { ok: true }` (le lot porte la provenance de son identifiant réservé : il est désormais
  annulable, choix 1).
- `tests/unit/d228-exigence-composants.test.ts`, `GARDES_NON_TEMOINS` : ajouter
  `'tests/integration/mandat-s06-versions.test.ts': 'garde par l’aide sur le seul cas des .doc convertis (versions d’un ancien format, original gardé) ; absent du flux de recette Windows (fichier .github non modifié)',`
- `docs/CONTRACTS.md` § 8 : ligne ci-dessus.

## Phrases du guide pour la coordination

Aucune (seul le guide 10 est touché, section « Plusieurs versions d'un même document dans le dossier »).

## Questions pour le propriétaire

Aucune bloquante. Le choix 1 (annuler un import de documents) pourra être confirmé à l'occasion.

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué.
- La date de modification est celle du fichier copié : une copie qui ne garde pas les dates rend le conflit de date muet ou faux (l'ordre
  du nom reste prioritaire).
- Le compte rendu CSV d'un lot (`core/imports/report.ts`, non attribué) dit « Mis à jour » pour une version ajoutée ; le message de la
  ligne précise « ajouté comme nouvelle version de … ».
- Focus clavier : après « Monter » sur le 2e fichier, le bouton devient désactivé et le focus n'est pas replacé.
