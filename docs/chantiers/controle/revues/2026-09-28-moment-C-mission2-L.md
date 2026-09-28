# Revue indépendante — chantier L (Formats), mission 2

- Date : 2026-09-28. Relecteur indépendant, **moment C** (`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à P-10).
  Revue en lecture seule : aucun fichier du dépôt principal modifié, aucun commit, aucun push. Aucun modèle d'IA ni
  service externe utilisé.
- Branche relue : `origin/claude/chantier-l-formats`.
  - **Tête revue : `b0fc457`**. Elle n'a pas bougé pendant la revue (`git fetch origin` au début et à la fin).
  - Commits de la mission : `aa8b1b8..b0fc457` (11 commits, dont la fusion `e6273f2` de `a352103`).
  - Code propre à L : `git diff a352103 b0fc457`, 40 fichiers. `git diff bf6d8f6 a352103` ne contient que 4 documents
    de la coordination.
- Assemblage (`origin/claude/cool-curie-c6snmd`) :
  - `a352103` au début de la revue (ancêtre de `b0fc457`) ;
  - **`1d9d72a` à la fin** (intégration de la mission 2 de K). La fusion à blanc, `npm run verify` et le contrôle des
    chevauchements ont été refaits sur `1d9d72a` (voir « Commandes et résultats »).
  - Le dépôt principal est passé de `a352103` à `1d9d72a` pendant la revue, du fait de la coordination. La revue n'y a
    rien modifié (`git status` vide à la fin).
- Autres branches : K `2d1838c` puis `0107a07` ; M `a8c0f8d` ; N `b7dc725` puis `2007d18`.
- Référentiel : `CLAUDE.md`, procédure P-1 à P-10, fiche `docs/chantiers/L-formats.md` (« Mission 2 », « Mission 2 —
  journal », demande L-6), LIV-20260928-1305-L, revue de la relance 4
  (`docs/chantiers/controle/revues/2026-09-28-moment-C-relance4-L.md`), registre des responsabilités.
- Méthode :
  - copies de travail temporaires (tête de L ; essais et mutations ; assemblage ; fusions L + K, L + M, L + N,
    `1d9d72a` + L, N `2007d18` + L), supprimées à la fin ;
  - lecture du diff et du code ; recherche dans tout `src/` ;
  - **41 essais** sur fichiers fabriqués (adaptateurs, API réelle, extension sur la fusion L + N) :
    `gen/essais-2026-09-28-mission2-L.test.ts.txt` ;
  - mesures mémoire en processus séparé (tas plafonné à 2 048 Mo) ;
  - **34 mutations** du code de L, 15 fichiers de tests ciblés (280 tests), plus une mutation de l'écran contre l'e2e
    et le rejeu de la mutation M5b de la revue R4.

## Verdict

**À corriger avant intégration.** Chevauchements : **aucun chevauchement trouvé** (P-3).

- Ce qui est solide [démontré] :
  - valeurs toujours écrites comme du texte (`=`, `+`, `-`, `@`, tabulation, retour chariot) en XLSX, ODS et PPTX ;
  - DTD et entités refusées avec un message français ;
  - macros, objets incorporés, liaisons DDE et OLE, connexions et formules externes signalées aux chemins usuels ;
  - réutilisation stricte : un seul lecteur XLSX, un seul écrivain de feuille, un seul détecteur, un seul ZIP ;
  - contrat additif ; matrice identique au rendu ; e2e de l'écran vert ; R4-L-1 corrigé ;
  - `npm run verify` vert sur la tête de L et sur la fusion avec l'assemblage `1d9d72a`.
- Ce qui empêche l'intégration :
  - **M2-L-1** : un modèle de classeur peut planter une divergence applicable au projet, et **bloquer l'application**
    à chaque génération (motif à retour arrière exponentiel ; le backend tourne dans le processus principal) ;
  - **M2-L-2** : **mémoire non bornée** ; un `.ods` de 2 761 octets fait tomber le processus à l'aperçu ; un `.xlsx` de
    104 Ko le fait tomber dès l'inspection ;
  - **M2-L-3** et **M2-L-4** : contenu actif non signalé (action PowerPoint qui lance un programme ; DDE dans une partie
    au nom inhabituel). Démontré aussi par une extension sur la fusion L + N : **installée sans constat bloquant**,
    contrairement à la règle R-17 ;
  - **M2-L-5** : la règle « ligne de liste en dernière ligne » ne suit pas celle de l'écrivain ; une ligne de total
    peut se retrouver au milieu de la liste générée, sans avertissement. Pour l'ODS, la limite déclarée est fausse ;
  - **M2-L-6** : métadonnées identifiantes restantes après l'export d'un classeur ;
  - **M2-L-7** : la fusion L + N fait échouer un test de N (`npm run check` rouge) ;
  - **M2-L-8** : 11 mutations non détectées, dont trois que la mission cite (`vbaProject.bin` de `xl/` et `ppt/`,
    auteurs des commentaires, noms `_pos.` non retirés).

## Constats

### M2-L-1 — [démontré] À corriger : noms définis `_pos.` du modèle non neutralisés : divergence plantée, génération bloquée

- **Où.**
  - `src/core/spreadsheets/xlsx-template.ts:291` retire les noms du modèle par `startsWith('_pos.')` sur la valeur
    brute (casse exacte, entités non décodées).
  - `:64` relit tout nom `^_pos\.…$` **sans tenir compte de la casse**. Un nom `_POS.<hex>.1` du modèle survit donc à
    la génération et il est relu comme une valeur générée. [lu, non exécuté] Même effet attendu pour un nom écrit avec
    une entité (`&#95;pos.…`), décodé à la lecture (`:330`) mais pas au retrait.
  - `:303-312` construit un motif `^…([\s\S]*?)…$` depuis le commentaire du nom ; `:342` l'applique au texte de la
    cellule. Avec des emplacements accolés, le temps croît de façon exponentielle.
  - `read()` est appelé à chaque génération (`service.ts:1229`), à la synchronisation externe (`service.ts:1157`) et
    pour les divergences. Le backend tourne dans le processus principal d'Electron (`src/main/main.ts:150`).
- **Preuves.**
  - Essai C1 : `_POS.` survit ; `read()` rend `[['pos:objectif', 'Valeur plantée'], ['pos:projet', 'P']]`. Témoin en
    minuscules : retiré.
  - Essai I1 (API) : juste après la génération, sans aucune modification, `documents.divergences` rend
    `["objectif","document_changed","Budget supprimé","Moderniser l’intranet",true]`. `documents.applyDivergence`
    écrit « Budget supprimé » dans le champ du projet.
  - Essai C2 : 5, 6, 7, 8 emplacements accolés → 1, 9, 65, 381 ms (facteur 6 à 7 par emplacement).
  - Essai I2 (API) : `documents.generate` passe de 8 ms à 865 ms avec 9 emplacements. [extrapolation] 12 emplacements :
    environ 4 minutes ; 15 : plusieurs heures, application figée.
  - Mutation M5 (noms `_pos.` du modèle non retirés) : **non détectée**.
- **Correction proposée.**
  - À la génération, retirer tout nom que `tagOfDefinedName` reconnaît (nom décodé, casse ignorée).
  - À l'inspection, le signaler (problème du fichier ou remarque).
  - Remplacer le motif par une extraction linéaire (découpe sur les textes fixes), ou borner le nombre d'emplacements et
    la longueur du commentaire.
  - Ajouter un test pour chaque cas (essais C1, C2, I1, I2 réutilisables).

### M2-L-2 — [démontré] À corriger : mémoire non bornée à la lecture des classeurs (plantage du processus)

- **ODS (code de L).** `src/core/spreadsheets/ods.ts:23`, `:80-93`. `MAX_REPEAT` borne chaque répétition (10 000), pas
  le total. Une ligne répétée 10 000 fois, avec une cellule répétée 10 000 fois, donne 10⁸ cellules.
  - `inspect` n'est pas touché (17 ms) ; **l'aperçu** (`documents.previewTemplate`) l'est.
  - Journal `gen/revue-m2-L-bombes.log`, tas plafonné à 2 048 Mo :
    - fichier de 2 755 octets, 1 bloc : 4,9 s, tas 1 212 Mo, 10 002 lignes d'aperçu, 400 millions de caractères ;
    - fichier de 2 761 octets, 3 blocs : « FATAL ERROR: Reached heap limit … JavaScript heap out of memory », code 134.
  - Essai F1 (1 000 × 10 000) : 10 000 001 cellules, aucune remarque dans `issues`.
- **XLSX (lecteur de l'import, réutilisé).** `src/core/imports/xlsx.ts:203` complète chaque ligne jusqu'à la colonne
  de la cellule. Une cellule en `XFD` (colonne 16 384) coûte 16 384 cases par ligne. L l'appelle à **chaque
  inspection** (`xlsx.ts:110`, via `readTemplateSheets`), donc dès le choix du fichier dans la boîte d'import.
  - 2 000 lignes (11 485 octets) : 3,0 s, tas 378 Mo.
  - 20 000 lignes (104 399 octets) : « JavaScript heap out of memory », code 134.
- **Mutation M34** (`MAX_REPEAT` retiré) : non détectée ; aucune borne n'est testée.
- **Correction proposée.**
  - ODS : borne du nombre total de cellules lues (refus français explicite).
  - XLSX : borne avant la lecture (nombre de lignes × plus grande colonne), côté L.
  - Demande à la coordination : borne dans `readSheet`. [lu, non exécuté] L'import (`imports/service.ts:216`) et les
    connecteurs (`connectors/files.ts:172`) appellent la même fonction, sans borne sur les colonnes.

### M2-L-3 — [démontré] À corriger : présentations PowerPoint, actions « exécuter un programme » et « macro » non signalées

- **Où.** `src/backend/modules/documents/pptx.ts:95` : le détecteur ne lit que les relations et
  `[Content_Types].xml`. Les diapositives ne sont pas analysées. Une action `ppaction://program` ou
  `ppaction://macro?name=…` (`a:hlinkClick`, `a:hlinkHover`), vers une relation `hyperlink` externe, est traitée comme
  un lien cliquable.
- **Écart avec l'ODP.** Pour l'ODP, un écouteur d'événement `presentation:event-listener` (action « execute ») est
  signalé : « Macro liée à un événement ».
- **Preuves.**
  - Essai E1 : présentation avec `ppaction://program` vers `file:///C:/Windows/System32/calc.exe` et
    `ppaction://macro?name=Lancer` → `activeContent` = `[]`. Témoin ODP signalé.
  - Essai X1, **fusion à blanc N `2007d18` + L**, par `extensions.inspect` puis `extensions.install` :
    - constats `[]` ; action `add` ; `added` = 1 ;
    - le modèle versé dans la bibliothèque contient toujours `ppaction://program`.
  - Or la règle d'extension (R-17, `plan.ts` de N) veut le contenu actif « toujours bloquant ». Témoin X2 : un objet
    incorporé est bien refusé (`template_active_content`).
  - Mutation M16 (relations PPTX non lues) : **non détectée**. Le fichier `objet-lie.pptx` du corpus a un objet lié
    externe, mais aucun test ne vérifie qu'il est signalé.
- **Correction proposée.**
  - Analyser les parties `ppt/**/*.xml` : `action` qui commence par `ppaction://program`, `ppaction://macro`,
    `ppaction://ole` ; contrôles `p:control`.
  - Tester l'objet lié externe de `objet-lie.pptx`.

### M2-L-4 — [démontré] À corriger : contenu actif des classeurs repéré par le nom usuel des parties seulement

- **Où.** `src/core/documents/active-content.ts:100` et `src/backend/modules/documents/xlsx.ts:27` : seules
  `xl/worksheets/*.xml`, `xl/externalLinks/*.xml` et `xl/connections.xml` sont analysées. Or l'emplacement d'une
  feuille vient des relations (`workbookSheets` la lit ailleurs sans difficulté).
- **Preuves.**
  - E2 : formule `cmd|' /C calc'!A0` dans une feuille rangée à `xl/feuilles/f1.xml` → emplacement `projet` trouvé,
    `activeContent` = `[]`. Même feuille au chemin usuel → signalée.
  - E3 : `ddeLink` dans `xl/liens/lien1.xml` (relation `externalLink`) → `[]`. Au chemin usuel → signalée.
  - E6 : formule DDE portée par un nom défini de `xl/workbook.xml`, utilisée par une cellule (`<f>Calcul</f>`) → `[]`.
  - Mutation M10 (feuilles retirées de `ACTIVE_PARTS`) : **non détectée**. La formule externe n'est testée que sur
    `findActiveContent` direct, jamais par l'adaptateur.
- **Correction proposée.** Analyser toutes les parties `xl/**/*.xml` (ou celles que désignent les relations) pour
  `f`, `ddeLink`, `oleLink`, `connection`, et le contenu des `definedName`. Tester par l'adaptateur.

### M2-L-5 — [démontré] À corriger : la règle de la ligne de liste ne suit pas l'écrivain ; limite ODS déclarée fausse

- **XLSX.**
  - L juge une ligne « remplie » si le texte lu par l'import n'est pas vide (`xlsx-template.ts:109`).
  - L'écrivain place les lignes ajoutées après la dernière ligne qui a un `<f>`, un `<is>` ou un `<v>`
    (`connectors/xlsx-sheet.ts:194-197`).
  - Une ligne de total à formule **sans valeur enregistrée** ([hypothèse] fichiers écrits par openpyxl, par exemple), ou
    un texte vide sous la liste, passe l'inspection. Les lignes générées vont alors **après** le total.
  - Essai I3 (API, publication acceptée, trois actions) : lignes produites
    `["1:Première","2:COUNTA(A1:A1)","3:Deuxième","4:Troisième"]`. Essais B1, B2.
- **ODS.**
  - B5 : cellule à formule sans paragraphe sous la liste → aucun problème ; la ligne de la formule passe de la ligne 2
    à la ligne 4 et désigne toujours `A1:A1`.
  - B4 : ligne de liste **qui porte une formule** → aucun problème en ODS (refusée en XLSX) ; formule recopiée telle
    quelle à chaque ligne.
  - Or la limite commune `SHEET_LIMITS` (`src/core/formats/documents.ts:24`), appliquée aussi à `ods` (`:68-75`) et
    publiée dans `docs/formats/MATRICE.md` (section « Classeur ODF »), dit : « ne porter aucune formule (sinon,
    problème du fichier : publication refusée) ». **Faux pour l'ODS.**
  - Mutations M31 (règle ODS retirée) et M32 (feuille non ramenée à 1 048 576 lignes) : **non détectées**. La règle
    ODS n'a aucun test.
- **Correction proposée.**
  - XLSX : même critère que l'écrivain (présence de `f`, `is`, `v` non vide).
  - ODS : `table:formula` et `office:value*` comptent comme remplis ; formule refusée dans la ligne de liste.
  - Un test par format.

### M2-L-6 — [démontré ; hypothèse sur Excel] À corriger : métadonnées identifiantes restantes dans un classeur exporté

- **Chemin d'enregistrement et réservation (D1).** `x15ac:absPath url="C:\Users\camille.martin\…"` et
  `<fileSharing userName="Camille Martin"/>` dans `xl/workbook.xml` :
  - `identifying` = `[]` ;
  - `anonymizedCopy` rend `[]` ;
  - la copie contient toujours `camille.martin` et `userName="Camille Martin"`.
  - [hypothèse, Excel absent] Excel 2013 et suivants écrivent ce chemin à chaque enregistrement.
- **Auteurs des commentaires (D2).** Ils ne sont reconnus que par le nom de partie `^xl/comments\d*\.xml$`
  (`src/core/documents/library.ts:136`).
  - `xl/comments1.xml` : détecté et retiré.
  - `xl/comments/comment1.xml` ([hypothèse] nom qu'écrit openpyxl) : ni détecté ni retiré.
- **Aucun test** des auteurs de commentaires, pour les classeurs comme pour les présentations. La fiche les annonce
  (journal 12:58Z). Mutations M28, M29, M30 : **non détectées**. Le comportement actuel aux noms usuels est juste
  (essais D2, D3).
- **Correction proposée.**
  - Ajouter `absPath`, `fileSharing/@userName` et les noms d'utilisateurs de `xl/revisions/` aux règles, ou écrire la
    limite.
  - Reconnaître les commentaires par leur élément racine (`comments` de SpreadsheetML), pas par le nom de partie.
  - Tester (essais D1 à D3 réutilisables).

### M2-L-7 — [démontré] À corriger (coordination, N ; P-9) : la fusion L + N fait échouer un test de N

- **Où.** `tests/integration/extensions-formats.test.ts:96` (fichier de N) attend exactement « (formats acceptés :
  .docx, .dotx, .odt, .ott) ». Avec L, le message cite 13 suffixes, car `CONTRIBUTION_FILES.template.suffixes` vient de
  `templateExtensions()` (`src/core/extensions/manifest.ts:60` de N).
- **Preuves.**
  - Fusion à blanc N `b7dc725` + L : `npm run check` → sortie 1 ; 1 échec, 1 171 réussis, 4 ignorés (101 fichiers).
  - Fusion N `2007d18` + L : même échec, seul (126 réussis sur 127 tests d'extensions).
- **Aussi.** Le commentaire de tête de `manifest.ts:9` (N) ne cite que `.docx`, `.dotx`, `.odt`, `.ott`.
- **À faire.** Ce n'est pas un fichier de L. La demande L-6 (4) dit « le prévenir », sans citer ce test. Texte proposé
  ci-dessous (« Demandes au coordinateur », point 2, (4)).

### M2-L-8 — [démontré] À corriger : preuves manquantes (mutations non détectées)

- Critère de la mission : chaque opération annoncée doit être prouvée par un test qui échoue si on casse le code.
- Non détectées, faute de test : **M5** (noms `_pos.` du modèle), **M10** (feuilles du détecteur), **M16** (relations
  PPTX), **M23** (`xl/vbaProject.bin`, `ppt/vbaProject.bin` : l'essai E4 montre qu'ils sont signalés), **M28, M29,
  M30** (auteurs des commentaires), **M31, M32** (règles ODS), **M33** (aperçu ODP par diapositive), **M34**
  (répétitions ODS).
- M6 (second lecteur de feuille dans `xlsx-template.ts`) : structurel, non détectable par un test ; la revue a vérifié
  qu'il n'existe pas (voir « Vérifié sans constat »).
- M12 : mutation équivalente. Le filtre de `xlsx.ts:120` (« doit être placée dans une ligne de tableau ») est du code
  mort : `inspectXlsxTemplate` ne compte jamais `outsideRow`.

### M2-L-9 — [démontré] Mineur : robustesse et messages

- **F2.** 150 000 lignes remplies : l'inspection refuse le fichier (« Ce fichier n'est pas un classeur Excel (.xlsx,
  .xltx) exploitable. »), avec le détail anglais « Maximum call stack size exceeded ». Cause :
  `Math.max(0, ...lignes)` (`xlsx-template.ts:109`). Le fichier est valide.
- **F3, I4.** DrawingML imbriqué sur 20 000 niveaux : `RangeError` non rattrapée. Par l'API : `INTERNAL`, « Erreur
  interne inattendue », détail anglais. Récursions : `drawingml.ts:117-127`, `:152`. Même constat en DOCX
  (préexistant).
- **F7.** Cellule à formule dont la valeur enregistrée est `{{projet}}` : l'inspection la recense sans problème ; la
  génération est refusée avec le détail technique « cellules calculées visées par un emplacement (A1) dans la feuille
  « Note » ». Ce devrait être un problème du fichier dès l'inspection (publication refusée).
- **B3.** Ligne de liste à la ligne 1 048 576 : lignes écrites jusqu'à 1 048 578, au-delà de la limite des tableurs,
  sans problème signalé.

### M2-L-10 — [démontré] Mineur : classeurs, cas non traités et non dits

- **H1.** Emplacement dans l'en-tête de page (`headerFooter`) ou dans une zone de texte (`xl/drawings/`) : ni recensé,
  ni remplacé, ni listé dans `leftover`. Le document produit garde `{{reference}}` et `{{projet}}`.
- **H2.** Ligne de liste dans un tableau Excel (`xl/tables/table1.xml`, `ref="A1:B2"`) : lignes ajoutées hors de la
  plage du tableau, sans remarque. `editSheetXml` rend pourtant `tables` ; les connecteurs de M s'en servent, L
  l'ignore.
- **Proposition.** Écrire ces limites dans les déclarations, ou les signaler dans le compte rendu de génération.

### M2-L-11 — [lu, démontré] Mineur : textes et compte rendu

- « produit un présentation .pptx » et « produit un présentation .odp » : `src/core/formats/documents.ts:49`, publié
  dans `docs/formats/MATRICE.md:245` et `:258`. Il faut « une présentation ».
- « (présentation ODF attendu) » : `src/backend/modules/documents/odt.ts:81` (essai M1 des messages). Il faut
  « attendue ».
- **Compte rendu de L (13:12Z).** « 98 fichiers (1 ignoré), 1117 tests verts ». Mesuré sur `b0fc457` : 100 fichiers
  (99 réussis, 1 ignoré), **1 158** tests. L'écart de 41 tests égale le nombre de tests de `formats-reels.test.ts`
  (`0e7b20b`) [hypothèse : décompte pris avant ce commit] ; l'écart de 2 fichiers n'est pas expliqué (97 fichiers sur
  `a352103`, 3 ajoutés par la mission).
- **Demande L-6, textes inexacts :**
  - « `.otp` rattaché à `.odp` » et « `.xltm` rattaché à `.xlsm` » : c'était déjà le cas dans FORMATS.md §3. Ce qui
    change : `.xltx` quitte la ligne `.xlsm`, et `.fodp` quitte la ligne `.odp`.
  - « `.xltx`, `.xltm`, `.otp`, `.fodp` ajoutées » : ces extensions figurent déjà dans FORMATS.md §3 ; elles sont
    regroupées autrement, pas ajoutées.
  - L-6 (3) propose une ligne `UC23.formats-classeurs`, alors que le registre a déjà `UC23.formats-classeurs-modeles`
    (« prévu ») : risque de ligne en double (P-1). Les fichiers inscrits au registre (`documents/{ods,xlsx}.ts`,
    `{pptx,odp}.ts`) ne correspondent pas au code : les adaptateurs ODS et ODP sont dans `odt.ts`.

### Informations (aucune action demandée à L)

- **I-1 [démontré, essai C3 ; hypothèse sur Excel].** Un nom défini généré peut dépasser 255 caractères (258 avec
  des noms d'emplacement et de colonne longs). La limite des tableurs est 255 ; rien ne le contrôle.
- **I-2 [démontré, essai E5].** ODS : une référence externe dans une formule (`['file:///C:/Partage/budget.ods'#…]`)
  n'est pas signalée. Seuls `DDE(` et `WEBSERVICE(` le sont.
- **I-3 [démontré, essai F5].** Une entrée `../../evasion.xml` est recopiée telle quelle dans le document produit.
  Rien n'est extrait sur le disque ; aucun fichier créé hors du dossier.
- **I-4 [démontré, essai F6].** 50 000 noms définis, 300 000 textes partagés, zone utilisée `A1:XFD1048576` :
  inspection + génération + relecture en 13,1 s ; la zone produite est `A1:B1`. `sharedStrings` est analysé quatre
  fois (une par lecture du modèle).
- **I-5 [lu].** `rowHasFormula` (`xlsx-template.ts:84`) reparcourt les lignes de la feuille pour y chercher `<f>`. Ce
  n'est pas un lecteur de valeurs. Il ignore les plages de formules matricielles, que `editSheetXml` bloque ensuite
  (erreur à la génération).
- **I-6 [démontré].** `tests/unit/formats-reels.test.ts` sans LibreOffice (racine absente) : « 1 skipped, no tests »,
  sortie 0. Avec LibreOffice 24.2 (`libreoffice-core`) : 41 tests réussis (23 `.otp`, 18 `.ots`). Il ne porte aucune
  marque `formats:` : il ne sert pas de preuve à la matrice et n'en masque aucune.

## Mutations

Référence : 15 fichiers de tests ciblés, 280 tests réussis (23 s). Chaque fichier modifié est restauré après la
mutation. Script : `gen/revue-m2-L-mutations.py` ; journal : `gen/revue-m2-L-mutations.log`.

| # | Mutation | Fichier | Résultat |
|---|---|---|---|
| M1 | Valeur `=`, `+`, `-`, `@` écrite comme formule `<f>` | `xlsx-template.ts` | **détectée** (1 échec, `formats-classeurs` : injection) |
| M2 | Valeur `=` écrite dans `table:formula` (ODS) | `odt.ts` | **détectée** (1 échec, `.ots` injection) |
| M3 | Ligne de liste non dernière acceptée | `xlsx-template.ts` | **détectée** (1) |
| M4 | Formule dans la ligne de liste acceptée | `xlsx-template.ts` | **détectée** (1) |
| M5 | Noms `_pos.` du modèle non retirés | `xlsx-template.ts` | **non détectée** (M2-L-1, M2-L-8) |
| M6 | Second lecteur de feuille simplifié | `xlsx-template.ts` | non détectée (structurel ; aucun second lecteur, vérifié) |
| M7 | Valeur relue = cellule entière | `xlsx-template.ts` | **détectée** (3) |
| M8 | Une seule ligne de liste écrite | `xlsx-template.ts` | **détectée** (1) |
| M9 | `.xltx` : type du paquet non converti | `xlsx.ts` | **détectée** (2) |
| M10 | Feuilles hors du détecteur (`ACTIVE_PARTS`) | `xlsx.ts` | **non détectée** (M2-L-4) |
| M11 | Export XLSX sans retrait (`docProps/core.xml` conservé) | `xlsx.ts` | **détectée** (3) |
| M12 | Filtre « ligne de tableau » retiré | `xlsx.ts` | non détectée (équivalente : code mort) |
| M13 | `readsBack: true` pour PPTX | `pptx.ts` | **détectée** (4) |
| M14 | Contrôle `readsBack` retiré du service | `service.ts` | **détectée** (1) |
| M15 | `.potx`, `.ppsx` : type du paquet non converti | `pptx.ts` | **détectée** (3) |
| M16 | Relations PPTX non lues par le détecteur | `pptx.ts` | **non détectée** (M2-L-3) |
| M17 | Export PPTX sans retrait | `pptx.ts` | **détectée** (4) |
| M18 | Notes de l'orateur non traitées | `pptx.ts` | **détectée** (4) |
| M19 | Liaison DDE non signalée | `active-content.ts` | **détectée** (2) |
| M20 | Connexion de données non signalée | `active-content.ts` | **détectée** (2) |
| M21 | Formule externe (DDE, `WEBSERVICE`) non signalée | `active-content.ts` | **détectée** (1) |
| M22 | Objets incorporés `xl/`, `ppt/` non signalés | `active-content.ts` | **détectée** (2) |
| M23 | Macros `xl/vbaProject.bin`, `ppt/vbaProject.bin` non signalées | `active-content.ts` | **non détectée** (M2-L-8) |
| M24 | Feuilles de macros Excel 4.0 non signalées | `active-content.ts` | **détectée** (1) |
| M25 | Liaison OLE non signalée | `active-content.ts` | **détectée** (1) |
| M26 | ODS : formule DDE, `WEBSERVICE` non signalée | `active-content.ts` | **détectée** (1) |
| M27 | ODS : plage liée à une base non signalée | `active-content.ts` | **détectée** (1) |
| M28 | Auteurs des commentaires XLSX non détectés | `library.ts` | **non détectée** (M2-L-6) |
| M29 | Auteurs des commentaires XLSX non retirés | `library.ts` | **non détectée** (M2-L-6) |
| M30 | Personnes et auteurs PPTX non retirés | `library.ts` | **non détectée** (M2-L-6) |
| M31 | Règle ODS de la ligne de liste retirée | `odt.ts` | **non détectée** (M2-L-5) |
| M32 | Feuille ODS non ramenée à 1 048 576 lignes | `odt.ts` | **non détectée** (M2-L-5) |
| M33 | Aperçu ODP sans découpage par diapositive | `odt.ts` | **non détectée** (M2-L-8) |
| M34 | Répétitions ODS non bornées | `ods.ts` | **non détectée** (M2-L-2) |
| E-1 | Écran : `TEMPLATE_EXTENSIONS` limité aux 4 premiers suffixes | `common.ts` | **détectée par l'e2e** `formats.spec.ts` (1 échec) ; journal `gen/revue-m2-L-e2e-mutation-ecran.log` |
| M5b | (revue R4) copie DOCX avec l'exemption ODF | `docx.ts` | **détectée** (1 échec, `formats-odf.test.ts`) : R4-L-1 corrigé |

Bilan : 21 détectées sur 34 ; 1 équivalente ; 1 structurelle ; **11 non détectées faute de test**.

## Vérifié sans constat

- **Formules toujours du texte [démontré, essais A1 à A3].**
  - XLSX : cellules d'emplacement, lignes ajoutées, cellule au format date → `t="inlineStr"`, aucun `<f>`.
  - Valeurs essayées : `=cmd|' /C calc'!A0`, `+1+1`, `-2+3`, `@SUM(1)`, tabulation, retour chariot, `=HYPERLINK(…)`.
    Relues à l'identique (tabulation et retour chariot échappés `_x0009_`, `_x000D_`).
  - ODS : cellule `office:value-type="string"`, jamais `table:formula`. PPTX : texte dans `a:t`.
- **DTD et entités [démontré, F4].** Milliard de rires dans `xl/sharedStrings.xml`, XXE dans une diapositive : refus
  VALIDATION, « Ce fichier n'est pas un classeur Excel (.xlsx, .xltx) exploitable. », détail « Déclaration de type de
  document non prise en charge ». Rien n'est résolu.
- **Métadonnées [démontré].**
  - D3 : auteurs PPTX anciens (`ppt/commentAuthors.xml`) et modernes (`ppt/authors.xml`) détectés et retirés.
  - D4 : `docProps/core.xml` illisible (UTF-7) → `metadata: true`, copie refusée (« Retrait des métadonnées
    identifiantes impossible : la partie docProps/core.xml est illisible… »), en XLSX comme en PPTX (règle L-5).
  - D5 : `docProps/custom.xml` vidé.
- **Contenu actif aux chemins usuels [démontré].** E4 : `xl/vbaProject.bin`, `ppt/vbaProject.bin` signalés ; DDE,
  connexion, objet incorporé : tests de L et mutations M19 à M27.
- **Réutilisation stricte [lu, grep sur tout `src/`].**
  - `readSheet`, `sharedStrings`, `workbookSheets`, `dateStyles` : appelés par l'import, les connecteurs et L, définis
    une seule fois (`src/core/imports/xlsx.ts`).
  - `editSheetXml` : connecteurs et `xlsx-template.ts:260` seulement.
  - Détection du contenu actif : `src/core/documents/active-content.ts` seulement.
  - ZIP : `src/backend/util/zip.ts` (et `backup/stream-zip.ts`, préexistant) ; XML : `src/core/documents/xml.ts` ; ODF :
    `odt.ts`, `odf.ts`, `active-content.ts` seulement.
- **ODS ramené à 1 048 576 lignes [démontré, B6]** après quatre lignes de liste.
- **Divergences PowerPoint** : `unavailable` = « La relecture des valeurs d'un document .pptx n'est pas prise en charge :
  comparez le document avec les données dans son éditeur. » (test de L, mutations M13, M14).
- **Contrat [lu].**
  - `TEMPLATE_FORMATS` passe de `['docx','odt']` à `['docx','odt','ods','odp','xlsx','pptx']` : additif.
  - `DocumentFormatAdapter.readsBack` : interne au module.
  - Aucun autre utilisateur de `TemplateFormat` ou `TEMPLATE_FORMATS` hors des fichiers de L, sur l'assemblage, K, M
    et N.
  - Le fichier est attribué à L : fiche (« Fichiers attribués ») et registre (`UC06.provenance-documents`,
    `documents.*`).
- **Régressions DOCX, ODT, connecteurs, import [démontré].** `documents.test.ts`, `formats-odf`, `formats-dotx`,
  `connectors-formats.test.ts`, `imports.test.ts`, `xlsx-sheet.test.ts` verts (référence des mutations, 280 tests) ;
  essai G1.
- **Migrations [démontré].** Aucune ajoutée ni modifiée ; `migrations-frozen.test.ts` : 21 réussis, 1 ignoré.
- **Dépendances [démontré].** `package.json` et `package-lock.json` inchangés ; `npm run licenses` : sortie 0.

## Chevauchements

- `node scripts/controle/check-overlaps.mjs --chantier L`, depuis une copie de l'assemblage `a352103` : 0 bloquant
  nouveau, 0 connu, 0 à examiner, 0 information ; L : 11 commits non intégrés ; **« aucun chevauchement trouvé »**.
- `--statique` sur `a352103` et sur `b0fc457` : « aucun chevauchement trouvé ». Mode complet sur `a352103` : 13
  informations, toutes préexistantes (CH-08, CH-11, CH-16, CH-22, CH-27, CH-28, CH-33, CH-34), aucune de L.
- Les 40 fichiers de `git diff a352103 b0fc457` sont tous dans « Fichiers attribués » de la fiche de L.
- Aucun fichier de M (`src/core/connectors/**`, `src/core/providers/**`), de K (`src/core/access/**`), de N
  (`src/core/extensions/**`) ni de la coordination (`src/core/imports/**`, `src/backend/util/**`,
  `docs/coordination/**`, `docs/STATUS.md`, `docs/CONTRACTS.md`, `docs/conception/**`, `package*.json`, `scripts/**`)
  n'est modifié.
- Aucun fichier commun avec les travaux non intégrés de K, M et N. Aucune de ces branches ne touche les modules
  réutilisés (`xlsx-sheet.ts`, `imports/xlsx.ts`, `documents/**`, `formats/**`, `zip.ts`).
- `git diff a352103 1d9d72a` (assemblage avancé) : aucun fichier en commun avec L.
- `--chantier L` relancé depuis une copie de l'assemblage **`1d9d72a`** : 0 bloquant nouveau, 0 connu, 0 à examiner,
  0 information ; L : 11 commits non intégrés ; « aucun chevauchement trouvé »
  (`gen/revue-m2-L-overlaps-chantier-L-1d9d72a.log`). Sur la fusion `1d9d72a` + L, le contrôle statique de
  `npm run verify` : « aucun chevauchement trouvé ».
- Un seul effet croisé : sémantique, pas de fichier partagé. Voir M2-L-7 (test de N).
- Registre : les lignes « prévu » `UC23.formats-presentations` et `UC23.formats-classeurs-modeles` citent des chemins
  inexistants (`documents/{pptx,odp}.ts`, `{ods,xlsx}.ts`). Aucune alerte, car `src/backend/modules/documents/**` est
  attribué à L. À corriger au report (demande 2).
- **Verdict (P-3) : aucun chevauchement trouvé.**

## Commandes et résultats

| Commande (copie temporaire) | Résultat |
|---|---|
| `npm run verify`, tête `b0fc457` | sortie 0 ; typage vert ; frontières « conformes » ; chevauchements « aucun chevauchement trouvé » ; **100 fichiers (99 réussis, 1 ignoré), 1 158 tests réussis, 4 ignorés** (77,6 s) ; **e2e : 57 réussis, 1 ignoré** (4,8 min) ; `gen/revue-m2-L-verify-b0fc457.log` |
| Fusion `a352103` + L | `git merge-tree --write-tree` = arbre `6697511`, **identique à celui de `b0fc457`** : même résultat que ci-dessus |
| Fusion `1d9d72a` (assemblage final, K intégré) + L, puis `npm run verify` | fusion automatique, arbre `f64b17c` ; sortie 0 ; frontières « conformes » ; « aucun chevauchement trouvé » ; **106 fichiers (105 réussis, 1 ignoré), 1 185 tests réussis, 4 ignorés ; e2e : 58 réussis, 1 ignoré** (4,8 min) ; `gen/revue-m2-L-verify-fusion-1d9d72a.log` |
| `git merge-tree --write-tree b0fc457` avec K `2d1838c` / `0107a07`, M `a8c0f8d`, N `b7dc725` / `2007d18` | sortie 0, sans conflit (arbres `64fa6e9`, `df7dddc`, `2d66981`, `58a45af`, `1b5c27a`) |
| Fusion L + K `2d1838c` : typage, `npx vitest run` | typage vert ; 106 fichiers (105 réussis, 1 ignoré), 1 184 tests réussis, 4 ignorés ; `gen/revue-m2-L-fusion-k-check.log` |
| Fusion L + M `a8c0f8d` : typage, `npx vitest run` | typage vert ; 102 fichiers (101 réussis, 1 ignoré), 1 195 tests réussis, 4 ignorés ; `gen/revue-m2-L-fusion-m-check.log` |
| Fusion L + N `b7dc725` : `npm run check` | **sortie 1** : typage vert, frontières conformes, « aucun chevauchement trouvé » ; 101 fichiers (1 en échec) ; **1 échec** (`extensions-formats.test.ts:96`), 1 171 réussis, 4 ignorés ; `gen/revue-m2-L-fusion-N-check.log` |
| Fusion N `2007d18` + L : 7 fichiers de tests d'extensions et essais X1, X2 | 127 tests : **1 échec** (le même), 126 réussis dont X1, X2 ; `gen/revue-m2-L-fusion-N2-extensions.log` |
| `node scripts/controle/check-overlaps.mjs --chantier L` (copies de `a352103`, puis de `1d9d72a`) | sortie 0 ; 0/0/0/0 ; « aucun chevauchement trouvé » les deux fois ; `gen/revue-m2-L-overlaps-chantier-L.log`, `gen/revue-m2-L-overlaps-chantier-L-1d9d72a.log` |
| `--statique` (`a352103`, `b0fc457`) ; mode complet (`a352103`) | sortie 0 ; « aucun chevauchement trouvé » ; 13 informations préexistantes |
| `npm run formats:matrice`, puis `npx vitest run tests/unit/formats-matrix.test.ts` | sortie 0 (10 tests) ; MD5 de `docs/formats/MATRICE.md` `d6bc8f27cb04a967ee53b2fa8303c2b9` avant et après ; `git status` vide |
| `npm run licenses` | sortie 0 ; aucune dépendance ajoutée |
| `npx vitest run tests/unit/migrations-frozen.test.ts` | 21 réussis, 1 ignoré ; aucune migration modifiée |
| `formats-reels.test.ts` sans LibreOffice (racine absente), puis avec | « 1 skipped, no tests », sortie 0 ; puis 41 réussis |
| Essais de la revue (`tests/unit/zz-revue-m2-L.test.ts`, `tests/integration/zz-revue-m2-L-api.test.ts`) | **38 réussis** (34 + 4) ; `gen/revue-m2-L-essais-final.log` |
| Essai des messages ; essais d'extension X1, X2 (fusion L + N) | 1 réussi ; 2 réussis ; `gen/revue-m2-L-essais-msg.log`, `gen/revue-m2-L-fusion-N-essais.log` |
| Bombes (esbuild puis `node --max-old-space-size=2048`) | ODS 1 bloc : 4,9 s, 1 212 Mo ; ODS 3 et 10 blocs : **plantage** (code 134) ; XLSX 2 000 lignes : 3,0 s, 378 Mo ; XLSX 20 000 lignes : **plantage** (code 134) ; `gen/revue-m2-L-bombes.log` |
| Mutations (34), référence 280 tests | 21 détectées, 11 non détectées, 1 équivalente, 1 structurelle ; `gen/revue-m2-L-mutations.log` |
| e2e `formats.spec.ts` avec la mutation E-1 (`node scripts/build.mjs` puis `node scripts/run-e2e.mjs tests/e2e/formats.spec.ts`) | 1 échec (attendu) |

## Non vérifié

- **Ouverture réelle dans Excel, Calc, PowerPoint, Impress** : seul `libreoffice-core` 24.2 est installé (ni Calc, ni
  Impress, ni Writer). Restent donc des hypothèses :
  - l'écriture de `x15ac:absPath` par Excel (M2-L-6) ;
  - la conservation des noms `_pos.`, de leur attribut `comment` et des signets `pos:` après enregistrement ;
  - [hypothèse] si Calc abandonne le `comment` des noms, une cellule mixte (« Note — {{projet}} ») serait relue en
    entier, et produirait une fausse divergence ;
  - le refus ou la réparation d'un nom de plus de 255 caractères (I-1) ;
  - le comportement de PowerPoint devant `ppaction://program` (avertissement de sécurité probable).
- Temps du motif au-delà de 9 emplacements : extrapolé, non exécuté (pour ne pas bloquer la machine).
- Limite mémoire du processus principal d'Electron : non mesurée. Mesures faites avec Node et un tas de 2 048 Mo.
- Import (UC-06) et connecteurs devant une cellule `XFD` : même fonction `readSheet` [lu], non exécuté par leur API.
- Bombe ZIP (taux de compression) : `package.ts` et `zip.ts` inchangés par la mission ; bornes existantes (50 Mo par
  fichier, 200 Mo décompressés au total, taille déclarée et CRC contrôlés) [lu], non rejouées.
- e2e sur les fusions L + K, L + M, L + N : non exécutés (tests Vitest seulement).
- `npm run verify` sous Windows.

## Demandes au coordinateur

1. **Ne pas intégrer L en l'état.** Relancer L avec M2-L-1 à M2-L-8 (préalables), et M2-L-9 à M2-L-11 (recommandés).
   Les essais de la revue peuvent servir de tests : inverser les essais « défaut » après correction.
2. **Demande L-6 : textes de report corrigés** (à appliquer à l'intégration, après la relance) :
   - (1) `docs/conception/FORMATS.md` §3.2, remplacer les lignes `.xlsx`, `.xlsm, .xltx, .xltm` et `.ods, .ots` par :
     - « | `.xlsx` | Microsoft, LibreOffice | **couvert F2** (import d'un projet, connecteur) ; **couvert F3** (modèle,
       module Documents) | **couvert F1** (aperçu de l'import ; texte des cellules d'un modèle) [F3] | **couvert F3**
       (modèle : emplacements dans les cellules, valeurs toujours en texte) | **couvert F2** (feuille de connecteur) ;
       **couvert F3** (copie d'un modèle, métadonnées retirées au choix) | `tests/integration/imports.test.ts`,
       `tests/integration/connectors-formats.test.ts`, `tests/integration/formats-classeurs.test.ts`,
       `tests/unit/formats-bench.test.ts` | »
     - « | `.xltx` (modèle) | Microsoft | **couvert F3** (modèle) | **couvert F1** [F3] | **couvert F3** (produit un
       `.xlsx`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-classeurs.test.ts`,
       `tests/unit/formats-bench.test.ts` | »
     - « | `.xlsm`, `.xltm` | Microsoft | à faire [F2 ; macros jamais exécutées] | à faire | à faire | à faire | — | »
     - « | `.ods`, `.ots` (ODF) | LibreOffice (et Microsoft) | **couvert F3** (modèle) | **couvert F1** [F2] |
       **couvert F3** (`.ots` produit un `.ods`) | **couvert F3** (copie d'un modèle) |
       `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-bench.test.ts` | »
   - (1 suite) §3.3, remplacer `.pptx, .potx, .ppsx` et `.odp, .otp, .fodp` par :
     - « | `.pptx`, `.potx`, `.ppsx` | Microsoft, LibreOffice | **couvert F3** (modèle) | **couvert F1** (texte des
       diapositives) [F3] | **couvert F3** (`.potx` et `.ppsx` produisent un `.pptx`) | **couvert F3** (copie d'un
       modèle) | `tests/integration/formats-presentations.test.ts`, `tests/unit/formats-bench.test.ts` ; divergences non
       relues (dit) | »
     - « | `.odp`, `.otp` | LibreOffice | **couvert F3** (modèle) | **couvert F1** [F3] | **couvert F3** (`.otp` produit
       un `.odp`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-presentations.test.ts`,
       `tests/unit/formats-bench.test.ts` | »
     - « | `.fodp` (ODF à plat) | LibreOffice | à faire [F2] | à faire [F3] | à faire [F3] | à faire [F3] | — | »
     - Aucune extension n'est ajoutée ni retirée : deux lignes sont scindées (`.xltx`, `.fodp`).
   - (1 suite) `docs/STATUS.md`, UC-23 à UC-28 : « chantier L, mission 2 : classeurs (`.xlsx`, `.xltx`, `.ods`, `.ots`)
     et présentations (`.pptx`, `.potx`, `.ppsx`, `.odp`, `.otp`) comme modèles, couverts (matrice
     `docs/formats/MATRICE.md`) ; divergences des présentations PowerPoint non relues (dit) ; ouverture réelle dans
     Excel, Calc, PowerPoint, Impress : recette ».
   - (2) `docs/CONTRACTS.md` : « 2026-09-28 | Module `documents` (L, mission 2) | `TEMPLATE_FORMATS` =
     `['docx','odt','ods','odp','xlsx','pptx']` : un modèle ou un document peut avoir ces formats ;
     `documents.divergences` rend `unavailable` (texte) pour un document `.pptx` (pas de relecture des valeurs) ;
     `templateExtensions()` rend 13 suffixes (`.docx, .dotx, .odt, .ott, .ods, .ots, .xlsx, .xltx, .odp, .otp, .pptx,
     .potx, .ppsx`) | additif ; un appelant qui compare la liste des suffixes à une liste fixe doit être revu
     (extensions, N) ».
   - (3) Registre, **mettre à jour les lignes existantes, sans en créer de nouvelles** (P-1) :
     - `UC23.formats-classeurs-modeles` : état « intégré » après intégration ; fichiers
       `src/core/spreadsheets/{ods,xlsx-template}.ts`, `src/backend/modules/documents/xlsx.ts`, adaptateur `ods` dans
       `src/backend/modules/documents/odt.ts` ; réutilise `src/core/imports/xlsx.ts` (lecture) et
       `src/core/connectors/xlsx-sheet.ts` (écriture) ; preuves `tests/integration/formats-classeurs.test.ts`,
       `tests/unit/formats-bench.test.ts`.
     - `UC23.formats-presentations` : même mise à jour ; fichiers `src/core/presentations/drawingml.ts`,
       `src/backend/modules/documents/pptx.ts`, adaptateur `odp` dans `odt.ts` ; preuves
       `tests/integration/formats-presentations.test.ts`.
     - `UC23.contenu-actif` : ajouter « étendu aux classeurs et présentations (`xl/`, `ppt/`, tableur ODF), mission 2 de
       L » (après correction de M2-L-3 et M2-L-4).
     - `UC23.formats-suites` et `UC40.fournisseurs-documents` : ajouter FMT-2 (partie modèles) et FMT-3, et le champ
       `readsBack` de `DocumentFormatAdapter`.
   - (4) **Prévenir N** (P-9), par une livraison :
     - « `templateExtensions()` passe à 13 suffixes (liste ci-dessus). À la fusion avec L,
       `tests/integration/extensions-formats.test.ts:96` échoue : il attend exactement « (formats acceptés : .docx,
       .dotx, .odt, .ott) ». Remplacer l'attente par une liste tirée de `templateExtensions()`, ou par un
       `toContain` sur le début de la liste. Mettre à jour le commentaire de tête de `src/core/extensions/manifest.ts:9`. »
     - « Les modèles de classeurs et de présentations d'une extension passent par `documents.inspectFile` et
       `documents.importTemplate` : les défauts M2-L-1 à M2-L-4 s'appliquent aussi à eux. Démontré : une présentation à
       action `ppaction://program` est installée sans constat bloquant (essai X1). »
3. **Nouvelle demande à la coordination (lecteur de l'import, P-10).** Borner `readSheet` (`src/core/imports/xlsx.ts`) :
   nombre de cellules ou colonne maximale. Un `.xlsx` de 104 Ko fait tomber le processus (M2-L-2). La borne protège
   aussi l'import (UC-06) et les connecteurs. En attendant, L borne de son côté avant l'appel.
4. **Recette.** Installer Calc et Impress (`libreoffice-calc`, `libreoffice-impress`) sur la machine de recette lèverait
   plusieurs hypothèses : conservation des noms `_pos.` et des signets, `absPath`, noms de plus de 255 caractères.

---

Faits vérifiés : [démontré] (exécution), [lu] (lecture du code). Hypothèses : [hypothèse] ; extrapolations :
[extrapolation]. Propositions : « Correction proposée ». Journaux et essais : `scratchpad/gen/revue-m2-L-*`,
`scratchpad/gen/essais-2026-09-28-mission2-L.test.ts.txt`.
