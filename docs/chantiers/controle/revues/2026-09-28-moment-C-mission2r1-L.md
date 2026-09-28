# Revue indépendante — chantier L (Formats), relance 1 de la mission 2

- Date : 2026-09-28. Relecteur indépendant, **moment C ciblé** (`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à
  P-10). Revue en lecture seule : aucun fichier du dépôt principal modifié, aucun commit, aucun push. Aucun modèle d'IA
  ni service externe utilisé.
- Branche relue : `origin/claude/chantier-l-formats`.
  - **Tête revue : `609ac13`** (`git fetch origin` au début et à la fin ; elle n'a pas bougé).
  - Commits de la relance : `a2ca932..609ac13` (3 commits : `912ae94`, `f6a1065`, `609ac13`), après la fusion `c05b265`
    de l'assemblage `fe12dcf`.
  - Code propre à L : `git diff fe12dcf 609ac13`, 42 fichiers (dernière fusion de l'assemblage dans L : `c05b265`,
    parent `fe12dcf`). Relance seule : `git diff c05b265 609ac13`, 15 fichiers. Mission 2 entière :
    `git diff bf6d8f6..609ac13` (122 fichiers, dont ceux de K, M et de la coordination déjà intégrés).
- Assemblage (`origin/claude/cool-curie-c6snmd`) : **`fe12dcf`** au début ; **`74abecf`** à la fin (intégration de la
  relance 2 de K ; aucun fichier commun avec L). Le contrôle des chevauchements et `npm run check` ont été refaits sur
  `74abecf` + L. Autres branches : K `285b918` (intégrée dans `74abecf`), M `99d7be8`, N `7598c63`.
- Référentiel : revue précédente `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2-L.md` (tête `b0fc457`,
  M2-L-1 à M2-L-11) ; LIV-20260928-1410-L (consignée dans `docs/coordination/LIVRAISONS.md` de `74abecf`) ;
  REP-20260928-1410-L-6 ; fiche de L (« Mission 2 — relance 1 », compte rendu de 14:27Z).
- Méthode :
  - copies de travail temporaires (tête de L ; essais ; mutations ; fusion à blanc assemblage + L + N par
    `git merge-tree` et `git read-tree`, sans commit), supprimées à la fin ;
  - lecture du diff et du code ; `git grep` sur tout `src/` ;
  - **rejeu des 41 essais** de la revue précédente, les essais « défaut » inversés ; **28 essais nouveaux** ;
    fichier `gen/essais-2026-09-28-mission2r1-L.test.ts.txt` (69 essais) ;
  - bombes mesurées en processus séparé (tas plafonné à 2 048 Mo) ;
  - **69 mutations** (32 de la revue précédente, motifs adaptés, M6 et M12 étant sans objet ; 37 nouvelles), 16 fichiers
    de tests ciblés (311 tests).

## Verdict

**À corriger avant intégration.** Chevauchements : **aucun chevauchement trouvé** (P-3).

- Ce qui est corrigé et prouvé [démontré] :
  - M2-L-1, M2-L-5, M2-L-6, M2-L-7 (côté L), M2-L-10, M2-L-11 : corrigés ; tests de L qui échouent sans la correction
    (mutations) ;
  - M2-L-3 et M2-L-4 : corrigés pour les cas de la revue précédente (casse, entités, espaces, dispositions, masques,
    notes, contrôles, feuilles et liaisons hors du chemin usuel, noms définis) ;
  - les 41 essais de la revue précédente passent une fois inversés ; rejoués tels quels sur `609ac13`, les 23 essais
    d'origine qui constataient un défaut (« défaut », « écart » B4, F3, I4) échouent tous (contrôle croisé) ;
  - fusion L + N : essai X1 désormais **bloqué** (`template_active_content`) ; `npm run check` vert ;
  - `npm run verify` vert ; réutilisations imposées respectées ; aucun fichier hors attribution.
- Ce qui empêche l'intégration (même nature que les préalables M2-L-2 à M2-L-4, corrigés en partie seulement) :
  - **M2R1-L-1** : la borne compte les **cellules**, pas les **caractères**. L'aperçu d'un `.ods` de 2 772 octets ou
    d'un `.xlsx` de 7 063 octets **fait tomber le processus** (mémoire épuisée) ;
  - **M2R1-L-2** : le motif `EXTERNAL_FORMULA` du détecteur est **quadratique**. Un `.xlsx` de 1 534 octets bloque
    l'inspection **56 s** ; le temps croît comme le carré de la longueur de la formule ;
  - **M2R1-L-3** : une action PowerPoint portée par `a:hlinkMouseOver` (propriétés d'un texte) n'est **pas
    signalée** ; une extension qui l'apporte est **installée sans constat bloquant** (fusion L + N) ;
  - **M2R1-L-4** : le détecteur n'analyse que les parties nommées `*.xml`. Une feuille rangée sous un autre nom est
    **lue et générée par L**, mais sa formule DDE **n'est pas signalée** (import sans confirmation, extension installée).
- Mineurs : M2R1-L-5 (imbrication profonde hors diapositives : erreur interne), M2R1-L-6 (ODS, liste à la dernière
  ligne ; limite déclarée inexacte), M2R1-L-7 (formule matricielle), M2R1-L-8 (8 mutations non détectées, dont les
  bornes des classeurs).

## Constats

### Suivi des constats de la revue précédente

| Constat | État à `609ac13` | Preuve (essais de la revue, tests de L, mutations) |
|---|---|---|
| M2-L-1 (noms `_pos.`, motif exponentiel) | **corrigé** | C1, C2, I1, I2 inversés verts ; C2 : 5 à 40 emplacements accolés en 0 ms ; I2 : génération 18, 14, 10 ms (0, 9, 40 emplacements) ; N2a à N2c ; mutations M5, M7, N1 à N4 détectées |
| M2-L-2 (mémoire) | **corrigé en partie** | F1 inversé (refus en 42 ms) ; N3a, N3b ; mais voir **M2R1-L-1** |
| M2-L-3 (actions PowerPoint) | **corrigé en partie** | E1 inversé ; N1a à N1e ; X1 bloqué ; mais voir **M2R1-L-3** et **M2R1-L-4** |
| M2-L-4 (contenu actif par nom de partie) | **corrigé en partie** | E2, E3, E6 inversés ; mais voir **M2R1-L-4** |
| M2-L-5 (ligne de liste) | **corrigé** | B1, B2, B4, B5, I3 inversés ; mutations M3, M4, M31, N34 à N36 détectées |
| M2-L-6 (métadonnées) | **corrigé** | D1, D2 inversés (`absPath` retiré, `fileSharing` anonymisé, commentaires reconnus par l'élément racine, y compris `xl/notes/n.xml`) ; mutations M28 à M30, N15 à N18 détectées |
| M2-L-7 (test de N) | **levé par N** | N `7598c63` lit `templateExtensions()` ; `extensions-formats.test.ts` : 6 réussis sur la fusion L + N |
| M2-L-8 (mutations non détectées) | **corrigé** pour les 11 citées | M5, M10, M16, M23, M28 à M34 désormais détectées ; voir **M2R1-L-8** |
| M2-L-9 (robustesse) | **corrigé en partie** | F2, F3, F7, B3, I4 inversés ; mais voir **M2R1-L-5** et **M2R1-L-7** |
| M2-L-10 (hors cellules, tableaux) | **corrigé** | H1, H2 inversés ; mutations N27, N28, N32, N33 détectées |
| M2-L-11 (textes) | **corrigé** | M1 inversé (« présentation ODF attendue », « classeur ODF attendu ») ; matrice « produit une présentation » |

### M2R1-L-1 — [démontré] À corriger : borne en cellules seulement ; l'aperçu d'un petit classeur épuise la mémoire

- **Où.**
  - `src/core/spreadsheets/ods.ts:97-114` : le budget `MAX_ODS_CELLS` compte les cellules. Une cellule répétée
    partage le même texte, quelle que soit sa longueur.
  - `src/core/documents/odf.ts:237` et `:561` : `text:s` produit `' '.repeat(text:c)`, sans borne.
  - `src/core/spreadsheets/ods.ts:122-129` (`sheetPreviewLines`) : chaque ligne d'aperçu joint le texte de toutes ses
    cellules. Même fonction pour l'aperçu XLSX (`xlsx.ts`), où un texte partagé peut être référencé par chaque cellule.
  - Inspection XLSX : `cellsWithPlaceholders` et `reviewOf` (`visibleText`, `content-review.ts:27`) parcourent le texte
    de chaque cellule ; le temps suit le total des caractères.
- **Preuves** (journal `gen/revue-m2r1-L-bombes.log`, tas plafonné à 2 048 Mo) :
  - `.ods` de 2 770 octets, aperçu : 2 000 009 954 caractères, 4,6 s, tas 2 005 Mo (à la limite) ;
  - `.ods` de 2 772 octets, aperçu : **« FATAL ERROR: Reached heap limit … JavaScript heap out of memory »**, code 134 ;
  - `.xlsx` de 7 063 octets, aperçu : **même plantage**, code 134 ;
  - `.xlsx` de 6 578 octets, inspection : 6,7 s ; essai N3f : 500, 1 000, 2 000 cellules → 1 912, 3 758, 6 610 ms.
    [extrapolation] 100 000 cellules d'un texte de 10 Mo : environ une heure, application figée (backend dans le
    processus principal).
  - L'inspection ODS n'est pas touchée (58 ms) : elle ne développe pas les répétitions.
- **Correction proposée.**
  - Borner les caractères lus (par cellule et pour le classeur), avec un refus français, dans `readOdsSheets` et
    `readTemplateSheets` ; borner `text:c`.
  - Ou tronquer le texte de chaque cellule d'aperçu et de relecture (comme `REVIEW_MAX_TEXT_LENGTH`) avant tout
    traitement.
  - Tester : aperçu ODS et XLSX, inspection XLSX (temps borné).

### M2R1-L-2 — [démontré] À corriger : motif `EXTERNAL_FORMULA` quadratique ; inspection bloquée

- **Où.** `src/core/documents/active-content.ts:132` : `…'?[A-Za-z0-9_.]+'?\|'?[^!']*'?!…`. Pour une formule sans
  `!`, chaque départ possible reparcourt la fin du texte. Appliqué à chaque `<f>` et, depuis la relance, à chaque
  `definedName` et à toutes les parties XML.
- **Antériorité.** Le motif existait à `b0fc457` (mutation M21 de la revue précédente) ; la revue précédente ne l'a pas
  vu. La relance élargit son champ (noms définis, toutes les parties).
- **Preuves.**
  - Essai N3d : 12 000, 24 000, 48 000 caractères → 67, 305, 1 375 ms (facteur 4 à 4,5 quand la longueur double).
    Même effet par un nom défini (1 483 ms pour 48 000 caractères).
  - Essai P3 (API) : `documents.inspectFile`, formule de 96 000 caractères → 3 313 ms.
  - Bombes : fichier de 1 348 octets → inspection 15,9 s ; fichier de **1 534 octets → 56,4 s**.
    [extrapolation] 1 Mo de formule : plusieurs heures.
  - Le motif ODS (`/\b(DDE|WEBSERVICE)\s*\(/i`) n'a pas ce défaut.
- **Correction proposée.** Motif linéaire (sans quantificateurs imbriqués), ou analyse par découpe (repérer `|` puis
  `!`), ou borne de la longueur analysée ; test de temps (formule de 100 000 caractères < 200 ms).

### M2R1-L-3 — [démontré ; hypothèse sur PowerPoint] À corriger : action au survol d'un texte (`a:hlinkMouseOver`) non signalée

- **Où.** `src/core/documents/active-content.ts:157` : seuls `hlinkClick` et `hlinkHover` sont lus. Le schéma
  DrawingML (propriétés d'un texte, `CT_TextCharacterProperties`) a aussi `hlinkMouseOver`.
- **Preuves.**
  - Essai N1f : action `ppaction://program` en `a:hlinkMouseOver` → `activeContent` = `[]` ; même action en
    `a:hlinkClick` → signalée.
  - Essai P1 (API) : `documents.importTemplate` **sans confirmation** ; l'action reste dans la copie conservée.
  - Essai X3, **fusion assemblage + L + N** : `extensions.inspect` → constats `[]`, action `add` ;
    `extensions.install` → `added` = 1. Or la règle R-17 veut le contenu actif toujours bloquant.
  - [hypothèse, PowerPoint absent] PowerPoint exécute l'action au survol du texte (réglage « Action au survol »).
  - Aucun test de L ne couvre `hlinkMouseOver` [lu].
- **Correction proposée.** Traiter `hlinkMouseOver` comme `hlinkHover` (ou tout élément DrawingML de type
  `CT_Hyperlink` portant `action`) ; test par l'adaptateur et par l'API.

### M2R1-L-4 — [démontré ; hypothèse sur Excel et PowerPoint] À corriger : parties non nommées `*.xml` hors du détecteur

- **Où.** `src/backend/modules/documents/xlsx.ts:32` (`ACTIVE_PARTS = /\.rels$|\.xml$/i`),
  `src/backend/modules/documents/pptx.ts:101`, `active-content.ts:102`. Or `modelOf` (`xlsx.ts:53-66`) lit les feuilles
  désignées par les relations, **quel que soit leur nom**. Le type d'une partie vient de `[Content_Types].xml`, pas de
  son suffixe.
- **Preuves.**
  - Essai N4 : feuille `xl/feuilles/f1.dat` (type déclaré) avec une formule DDE : emplacement `projet` trouvé ;
    génération faite ; formule recopiée dans le document produit ; `activeContent` = `[]`. Même feuille nommée
    `f1.xml` : signalée.
  - Essai P2 (API) : modèle importé, publié et généré **sans confirmation**.
  - Essai X4 (fusion L + N) : extension **installée sans constat bloquant**.
  - Essai N1g : diapositive `ppt/slides/slide1.dat` avec une action « programme » : `[]` (L ne lit pas cette
    diapositive comme texte).
  - [hypothèse, Excel et PowerPoint absents] les suites ouvrent une partie d'après son type déclaré.
- **Correction proposée.** Analyser toute partie dont le type déclaré (Default ou Override) est XML, ou toute partie
  désignée par une relation ; à défaut, refuser (problème du fichier) une partie lue par L dont le nom ne finit pas par
  `.xml`. Tester par l'adaptateur et par l'API.

### M2R1-L-5 — [démontré] Mineur : imbrication profonde hors des diapositives : erreur interne

- **Où.** Parcours récursifs : `walkResolved` (`active-content.ts:53-68`), `findIdentifyingMetadata`
  (`library.ts:172`), parcours ODF (`odf.ts:255`). La borne de 256 niveaux (`drawingDepthProblem`) ne vaut que pour les
  parties de texte d'une présentation.
- **Preuves.** Essai N3e : `docProps/app.xml` imbriqué sur 20 000 niveaux → `RangeError: Maximum call stack size
  exceeded` en XLSX et en PPTX (détecteur) ; `anonymizedCopy` XLSX : même erreur (`library.ts`) ; ODS, cellule à
  20 000 `text:span` : même erreur (`odf.ts`). Essai P4 (API) : `INTERNAL`, détail anglais « Maximum call stack size
  exceeded ». Une feuille XLSX profonde est, elle, refusée en français.
- **Antériorité.** L'erreur de `library.ts` et `odf.ts` existait avant la relance (DOCX et ODT compris, essai F3).
  La relance ajoute le détecteur comme premier point de chute (toutes les parties XML).
- **Correction proposée.** Mesurer la profondeur de toute partie analysée (fonction commune, comme
  `drawingDepthProblem`), ou parcours itératifs ; refus français.

### M2R1-L-6 — [démontré] Mineur : ODS, ligne de liste à la dernière ligne ; limite déclarée inexacte

- **Preuve.** Essai O1 : liste à la ligne 1 048 576 → aucun problème ; feuille produite de **1 048 578 lignes**.
- **Écart.** Le XLSX refuse ce cas (M2-L-9). La limite déclarée de l'ODS dit : « Une feuille ODF de plus de
  1 048 576 lignes (répétitions comprises) est ramenée à cette limite après une liste. » C'est faux ici :
  `capSheetRows` (`ods.ts:186-204`) ne réduit que la dernière ligne vide.
- **Correction proposée.** Même problème du fichier qu'en XLSX, ou limite écrite exacte.

### M2R1-L-7 — [démontré] Mineur : cellule couverte par une formule matricielle

- **Preuve.** Essai O4 : cellule `A2` sans `<f>` propre, dans la plage `A1:A2` d'une formule matricielle, avec
  `{{projet}}` : inspection sans problème ; génération refusée : « cellules calculées visées par un emplacement (A2) ».
- **Proposition.** Reprendre, dans `sheetFacts`, les plages `t="array"` et `t="dataTable"` comme le fait l'écrivain
  (`xlsx-sheet.ts:180-190`). Le cas est rare.

### M2R1-L-8 — [démontré] Mineur : 8 mutations non détectées ; bornes des classeurs sans test qui les isole

- **Bornes (point 3 de la demande).** `TEMPLATE_MAX_CELLS` fonctionne et s'additionne bien sur plusieurs feuilles
  (essai N3b : 2 × 400 lignes acceptées ; 2 × 600 lignes refusées, « … atteint dans la feuille « F3 » » ; une feuille
  de 1 001 lignes refusée par la borne de `readSheet`). Mais aucun test de L ne l'isole : le seul test accepte
  « Feuille trop grande » **ou** « Classeur trop grand » (`formats-robustesse.test.ts:96`). Mutations N22 (total non
  contrôlé) et N23 (`maxCells` non transmis) : **non détectées**. Même lacune pour le budget ODS (N20, N21).
- **Détecteur.** N7 (casse de `ppaction://`), N8 (espaces), N11 et N14 (espaces de noms stricts) : non détectées.
  Le comportement actuel est juste (essais N1a, N1d) ; il n'est pas protégé par un test de L.
- **Correction proposée.** Reprendre les essais N1a, N1d, N3a (trois feuilles) et N3b comme tests de L, avec les
  messages exacts ; ajouter un cas SpreadsheetML strict.

### Informations (aucune action demandée à L)

- **I-1 [lu].** `sheetFacts` (`xlsx-template.ts:134-165`) recopie le critère « ligne remplie » de l'écrivain
  (`hasValue`, `xlsx-sheet.ts:194-197`, fichier de M). Ce n'est ni un lecteur de valeurs ni un écrivain, mais la règle
  existe en deux endroits (cause de M2-L-5). Proposition (P-10) : demander à M d'exporter `lastFilledRow(sheetXml)`.
  `colIndex` (`xlsx-template.ts:113`) recopie `columnIndex` (privé, `imports/xlsx.ts:151`).
- **I-2 [démontré, N2b, N2c].** Noms à préfixe voisin (espace initial, `ſ`, `＿`, `．`, espace de largeur nulle) ou dans
  un second bloc `definedNames` : conservés dans le classeur produit, mais **jamais relus** (aucune divergence plantée).
- **I-3 [démontré, N1b, N1e].** Actions `ppaction://hlinkfile` et `hlinkpres` signalées (prudent). Lien cliquable
  vers un exécutable, sans action : non signalé (même règle que le DOCX, lien jamais chargé à l'ouverture).
- **I-4 [démontré].** Inchangés : noms générés de plus de 255 caractères (C3 : 258) ; référence externe dans une
  formule ODS (E5) ; plage de base de données ODS non étendue (O3).
- **I-5 [démontré, sous charge].** Temps : F6 (50 000 noms, 300 000 textes partagés) : inspection 16,3 s, total
  22,1 s ; N3c (200 000 noms) : 8,4 s + 3,2 s + 2,4 s ; 1 000 000 de textes partagés : 20,6 s, tas 859 Mo ; 300 000
  noms : 5,5 s, tas 702 Mo. Bornés, sans plantage. La relance analyse désormais toutes les parties XML (coût
  supplémentaire non comparé à `b0fc457`).
- **I-6 [démontré].** ODS : en-tête de page (`styles.xml`) et zone de texte (`draw:frame`) recensés et remplacés
  (O2) : la limite « hors cellules » ne concerne bien que le XLSX.
- **I-7 [lu].** Compte rendu de L : « 108 fichiers (1 ignoré), 1 255 tests (4 ignorés), e2e 59 (1 ignoré) ». Mesuré :
  109 fichiers (108 réussis, 1 ignoré), 1 255 réussis, 4 ignorés ; e2e 59 réussis, 1 ignoré. Conforme.

## Mutations

Référence : 16 fichiers de tests ciblés, **311 tests réussis**. Chaque fichier modifié est restauré après la mutation.
Script : `gen/revue-m2r1-L-mutations.py` ; journaux : `gen/revue-m2r1-L-mutations.log`,
`gen/revue-m2r1-L-mutations-reference.log`. M6 (second lecteur) et M12 (code mort retiré par L) ne sont plus
applicables : aucun second lecteur (vérifié par `git grep`) ; le filtre est retiré.

N4 a bloqué le test « 30 emplacements accolés » (motif exponentiel rétabli) : la revue a arrêté l'exécution après
6 min 25 s et restauré le fichier ; comptée détectée. N5 à N37 : `gen/revue-m2r1-L-mutations-suite.py N5` (même
journal).

| # | Mutation | Fichier | Résultat |
|---|---|---|---|
| M1 | Valeur `=`, `+`, `-`, `@` écrite comme formule `<f>` | `xlsx-template.ts` | **détectée** (2) |
| M2 | Valeur `=` écrite dans `table:formula` (ODS) | `odt.ts` | **détectée** (1) |
| M3 | Ligne de liste non dernière acceptée | `xlsx-template.ts` | **détectée** (4) |
| M4 | Formule dans la ligne de liste acceptée | `xlsx-template.ts` | **détectée** (1) |
| M5 | Noms `_pos.` du modèle non retirés | `xlsx-template.ts` | **détectée** (2) — non détectée à `b0fc457` |
| M7 | Valeur relue = cellule entière | `xlsx-template.ts` | **détectée** (3) |
| M8 | Une seule ligne de liste écrite | `xlsx-template.ts` | **détectée** (2) |
| M9 | `.xltx` : type du paquet non converti | `xlsx.ts` | **détectée** (2) |
| M10 | Feuilles hors du détecteur | `xlsx.ts` | **détectée** (2) — non détectée à `b0fc457` |
| M11 | Export XLSX sans retrait | `xlsx.ts` | **détectée** (6) |
| M13 | `readsBack: true` pour PPTX | `pptx.ts` | **détectée** (4) |
| M14 | Contrôle `readsBack` retiré du service | `service.ts` | **détectée** (1) |
| M15 | `.potx`, `.ppsx` : type du paquet non converti | `pptx.ts` | **détectée** (3) |
| M16 | Aucune partie PPTX lue par le détecteur | `pptx.ts` | **détectée** (4) — non détectée à `b0fc457` |
| M17 | Export PPTX sans retrait | `pptx.ts` | **détectée** (5) |
| M18 | Notes de l'orateur non traitées | `pptx.ts` | **détectée** (4) |
| M19 à M22 | Liaison DDE, connexion, formule externe, objets incorporés non signalés | `active-content.ts` | **détectées** (3, 2, 3, 3) |
| M23 | Macros `xl/`, `ppt/vbaProject.bin` non signalées | `active-content.ts` | **détectée** (1) — non détectée à `b0fc457` |
| M24 à M27 | Macros Excel 4.0, OLE, formule ODS, base ODS non signalées | `active-content.ts` | **détectées** (1 chacune) |
| M28 à M30 | Auteurs des commentaires et personnes non détectés ou non retirés | `library.ts` | **détectées** (1, 1, 4) — non détectées à `b0fc457` |
| M31 | Règle ODS de la ligne de liste retirée | `odt.ts` | **détectée** (1) — non détectée à `b0fc457` |
| M32 | Feuille ODS non ramenée à 1 048 576 lignes | `odt.ts` | **détectée** (1) — non détectée à `b0fc457` |
| M33 | Aperçu ODP sans découpage par diapositive | `odt.ts` | **détectée** (1) — non détectée à `b0fc457` |
| M34 | Répétitions ODS non bornées | `ods.ts` | **détectée** (1) — non détectée à `b0fc457` |
| N1 | `_pos.` : casse exacte au retrait | `xlsx-template.ts` | **détectée** (2) |
| N2 | `_pos.` : nom brut au retrait (entités) | `xlsx-template.ts` | **détectée** (1) |
| N3 | `_pos.` : remarque d'inspection retirée | `xlsx.ts` | **détectée** (2) |
| N4 | Relecture par le motif à retour arrière (ancien code) | `xlsx-template.ts` | **détectée** (le test « 30 emplacements accolés » ne se termine pas) |
| N5 | `ppaction` : programme, macro, `ole` traités comme navigation | `active-content.ts` | **détectée** (2) |
| N6 | `ppaction` : survol (`hlinkHover`) ignoré | `active-content.ts` | **détectée** (1) |
| N7 | `ppaction` : casse exacte (`/i` retiré) | `active-content.ts` | **non détectée** (comportement juste, essai N1a ; aucun test de L) |
| N8 | `ppaction` : espaces non retirés (`trim` retiré) | `active-content.ts` | **non détectée** (idem) |
| N9 | Contrôle `p:control` non signalé | `active-content.ts` | **détectée** (1) |
| N10 | PPTX : diapositives non lues (relations et types seulement) | `pptx.ts` | **détectée** (3) |
| N11 | Espace de noms strict DrawingML retiré | `active-content.ts` | **non détectée** (comportement juste, essai N1d) |
| N12 | DDE : retour au filtre par nom de partie | `xlsx.ts` | **détectée** (2) |
| N13 | DDE : noms définis non analysés | `active-content.ts` | **détectée** (1) |
| N14 | Espace de noms strict SpreadsheetML retiré | `active-content.ts` | **non détectée** (aucun essai ni test) |
| N15, N16 | `absPath` non détecté ; non retiré | `library.ts` | **détectées** (1, 1) |
| N17, N18 | `fileSharing userName` ; révisions partagées : règles retirées | `library.ts` | **détectées** (1, 1) |
| N19 | `MAX_ODS_CELLS` très haute | `ods.ts` | **détectée** (1) |
| N20 | `MAX_ODS_CELLS` : cellules répétées d'une ligne non comptées | `ods.ts` | **non détectée** |
| N21 | `MAX_ODS_CELLS` : budget jamais décompté (borne par ligne seulement) | `ods.ts` | **non détectée** (essai N3a, trois feuilles, la couvrirait) |
| N22 | `TEMPLATE_MAX_CELLS` : total du classeur non contrôlé | `xlsx-template.ts` | **non détectée** (essai N3b la couvre) |
| N23 | `readSheet` appelé sans `maxCells` (borne par défaut 2 000 000) | `xlsx-template.ts` | **non détectée** |
| N24 | `TEMPLATE_MAX_CELLS` très haute | `xlsx-template.ts` | **détectée** (1) |
| N25, N26 | Profondeur DrawingML : contrôle retiré ; borne 10⁹ | `pptx.ts`, `drawingml.ts` | **détectées** (1, 1) |
| N27 à N33 | En-tête ; tableau Excel ; dernière ligne (inspection, génération) ; cellule calculée ; zone de texte ; compte rendu | `xlsx-template.ts`, `xlsx.ts` | **détectées** (1 chacune) |
| N34 à N36 | Ligne remplie XLSX ; ligne remplie ODS ; formule de la ligne de liste ODS | `xlsx-template.ts`, `ods.ts` | **détectées** (2, 1, 1) |
| N37 | Accord « attendue » retiré | `odt.ts` | **détectée** (1) |

Bilan : **69 mutations exécutées ; 61 détectées ; 8 non détectées** (N7, N8, N11, N14, N20, N21, N22, N23). Les 11
mutations non détectées de la revue précédente le sont toutes désormais. M6 et M12 sans objet.

## Chevauchements

- `node scripts/controle/check-overlaps.mjs --chantier L`, depuis une copie de l'assemblage `fe12dcf`, puis de
  `74abecf` : 0 bloquant nouveau, 0 connu, 0 à examiner, 0 information ; L : 16 commits non intégrés ; **« aucun
  chevauchement trouvé »**, sortie 0 les deux fois.
- `git diff fe12dcf 74abecf` (18 fichiers, relance 2 de K) : aucun fichier en commun avec L.
- `--statique` sur `fe12dcf` et sur `609ac13` : « aucun chevauchement trouvé », sortie 0.
- Les 42 fichiers de `git diff fe12dcf 609ac13` sont tous dans « Fichiers attribués » de la fiche de L.
- Aucun fichier de la coordination (`src/core/imports/**`, `src/backend/util/**`, `docs/coordination/**`,
  `docs/STATUS.md`, `docs/CONTRACTS.md`, `docs/conception/**`, `scripts/**`, `package*.json`), de K
  (`src/core/access/**`), de M (`src/core/connectors/**`, `src/core/providers/**`) ni de N (`src/core/extensions/**`,
  `src/backend/modules/extensions/**`) n'est modifié.
- Aucun fichier commun avec les travaux non intégrés de K (`285b918`), M (`99d7be8`) et N (`7598c63`).
- Réutilisations imposées [lu, `git grep` sur `609ac13`] : `readSheet` appelé par l'import, les connecteurs et
  `xlsx-template.ts:173` seulement ; `editSheetXml` par les connecteurs et `xlsx-template.ts:354` ; un seul détecteur
  (`findActiveContent`, `findOdfActiveContent` dans `active-content.ts`) ; un seul ZIP (`src/backend/util/zip.ts`) ;
  un seul analyseur XML (`src/core/documents/xml.ts`). `src/core/imports/xlsx.ts` non modifié par L. Voir I-1.
- **Verdict (P-3) : aucun chevauchement trouvé.**

## Commandes et résultats

| Commande (copie temporaire) | Résultat |
|---|---|
| `npm run verify`, tête `609ac13` | sortie 0 ; typage vert ; frontières « conformes » ; « aucun chevauchement trouvé » ; **109 fichiers (108 réussis, 1 ignoré), 1 255 tests réussis, 4 ignorés** (153,7 s) ; **e2e : 59 réussis, 1 ignoré** (5,9 min) ; total 8 min 56 s ; `gen/revue-m2r1-L-verify-609ac13.log` |
| Fusion assemblage `fe12dcf` + L | `fe12dcf` est ancêtre de `609ac13` ; `git merge-tree --write-tree` = arbre `f1b644f`, **identique à celui de `609ac13`** : même résultat que ci-dessus |
| `git merge-tree --write-tree 609ac13` avec K `285b918`, M `99d7be8`, N `7598c63` | sortie 0, sans conflit (arbres `5aef388`, `f7bd1ee`, `2cbfa1b`) |
| Fusion assemblage + L + N (arbre `2cbfa1b`, lu dans une copie de `fe12dcf`) : `npm run check` | **sortie 0** ; typage vert ; frontières conformes ; « aucun chevauchement trouvé » ; **111 fichiers (110 réussis, 1 ignoré), 1 284 tests réussis, 4 ignorés** ; `gen/revue-m2r1-L-fusion-LN-check.log` |
| Même fusion : `tests/integration/extensions-formats.test.ts` et essais X1, X1b, X2, X3, X4 | 11 réussis (6 + 5) ; X1 : `template_active_content`, action `refused` ; X3, X4 : défauts constatés ; `gen/revue-m2r1-L-fusion-LN-extensions.log` |
| `node scripts/controle/check-overlaps.mjs --chantier L` (copies de `fe12dcf`, puis de `74abecf`) | sortie 0 ; 0/0/0/0 ; « aucun chevauchement trouvé » les deux fois ; `gen/revue-m2r1-L-overlaps-chantier-L.log`, `gen/revue-m2r1-L-overlaps-chantier-L-74abecf.log` |
| Fusion assemblage final `74abecf` + L (`git merge-tree` : arbre `9479763`, sans conflit) : `npm run check` | **sortie 0** ; frontières conformes ; « aucun chevauchement trouvé » ; **112 fichiers (111 réussis, 1 ignoré), 1 263 tests réussis, 4 ignorés** (2 min 47 s) ; e2e non relancés (aucun fichier commun) ; `gen/revue-m2r1-L-fusion-74abecf-check.log` |
| `--statique` (`fe12dcf`, `609ac13`) | sortie 0 ; « aucun chevauchement trouvé » |
| `npm run formats:matrice`, puis `npx vitest run tests/unit/formats-matrix.test.ts` | sortie 0 ; 10 tests réussis ; MD5 de `docs/formats/MATRICE.md` `daf60d1dc72a43677dfe71d292702caa` avant et après ; `git status` vide ; `gen/revue-m2r1-L-matrice.log` |
| `npm run licenses` | sortie 0 ; `package.json` et `package-lock.json` inchangés ; `gen/revue-m2r1-L-licenses.log` |
| Migrations | aucune ajoutée ni modifiée (`git diff fe12dcf 609ac13`) ; `migrations-frozen.test.ts` vert dans `npm run verify` |
| Essais de la revue, tête `609ac13` : `zz-revue-m2r1-L.test.ts` (51), `-api` (8), `-msg` (1), `-ods` (4) | **64 réussis** ; `gen/revue-m2r1-L-essais-unit.log`, `-essais-api.log`, `-essais-ods.log` |
| Essais d'origine (non inversés) de la revue précédente, tête `609ac13` | **23 échecs** (tous les essais « défaut » et « écart »), 15 réussis : contrôle croisé des corrections ; `gen/revue-m2r1-L-essais-origine.log` |
| Bombes (esbuild puis `node --max-old-space-size=2048`) | voir M2R1-L-1, M2R1-L-2, I-5 ; `gen/revue-m2r1-L-bombes.log` |
| Mutations (69), référence 311 tests (27 s) | **61 détectées, 8 non détectées** (N7, N8, N11, N14, N20 à N23) ; N4 détectée par blocage du test ; `gen/revue-m2r1-L-mutations.log` |
| Import et connecteurs (`imports.test.ts`, `connectors-formats.test.ts`, `xlsx-sheet.test.ts`) ; DOCX et ODT (`documents.test.ts`, `formats-odf`, `formats-dotx`) | verts (référence des mutations, 311 tests) ; G1, G2 verts |

## Non vérifié

- **Ouverture réelle dans Excel, Calc, PowerPoint, Impress** (non installés) : exécution de `hlinkMouseOver` par
  PowerPoint (M2R1-L-3) ; ouverture d'une partie non nommée `*.xml` (M2R1-L-4) ; validité d'un `mc:Choice` vidé après
  retrait de `absPath` ; conservation des noms `_pos.` ; noms de plus de 255 caractères.
- Temps au-delà des mesures (M2R1-L-1, M2R1-L-2) : extrapolés, non exécutés, pour ne pas bloquer la machine chargée.
- Limite mémoire du processus principal d'Electron : non mesurée (mesures faites avec Node et un tas de 2 048 Mo).
- e2e sur la fusion L + N et sur la fusion `74abecf` + L : non exécutés (`npm run check` seulement ; `npm run verify`
  complet fait sur `fe12dcf` + L, arbre identique à `609ac13`).
- Comparaison des temps avec `b0fc457` (coût de l'analyse de toutes les parties XML) : non faite.
- `npm run verify` sous Windows.

## Demandes au coordinateur

1. **Ne pas intégrer L en l'état.** Relancer L avec M2R1-L-1 à M2R1-L-4 (préalables) et M2R1-L-5 à M2R1-L-8
   (recommandés). Les essais « DÉFAUT » de `gen/essais-2026-09-28-mission2r1-L.test.ts.txt` peuvent servir de tests,
   une fois inversés. Tout le reste de la relance est vérifié et peut être gardé tel quel.
2. **Prévenir N (P-9)** : aucune modification de N n'est requise. La règle R-17 de N (contenu actif bloquant) dépend
   du détecteur de L ; M2R1-L-3 et M2R1-L-4 se corrigent chez L seulement.
3. **Textes de report L-6** (à appliquer à l'intégration, après la relance ; ils remplacent ceux de la revue
   précédente, qui retiraient des preuves et « export d'une vue à faire ») :
   - (1) `docs/conception/FORMATS.md` §3.2, remplacer les lignes `.xlsx`, `.xlsm, .xltx, .xltm` et `.ods, .ots` par :
     - « | `.xlsx` | Microsoft, LibreOffice | **couvert F2** (données d'une feuille : import d'un projet, connecteur) ;
       **couvert F3** (modèle, module Documents) | **couvert F1** (aperçu tabulaire de l'import ; texte des cellules
       d'un modèle) [F3] | **couvert F3** (modèle : emplacements dans les cellules, valeurs toujours écrites en texte)
       | **couvert F2** pour une feuille de connecteur (fidélité déclarée par le chantier M ; seules les cellules
       synchronisées changent, autres feuilles, styles et formules repris) ; **couvert F3** (copie d'un modèle,
       métadonnées identifiantes retirées au choix) ; export d'une vue à faire | `tests/integration/imports.test.ts`,
       `tests/e2e/imports.spec.ts`, `tests/integration/connectors.test.ts`, `tests/unit/xlsx-sheet.test.ts`,
       `tests/e2e/connectors.spec.ts`, `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-bench.test.ts`,
       `tests/unit/formats-robustesse.test.ts` | »
     - « | `.xltx` (modèle) | Microsoft | **couvert F3** (modèle) | **couvert F1** [F3] | **couvert F3** (produit un
       `.xlsx`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-classeurs.test.ts`,
       `tests/unit/formats-bench.test.ts` | »
     - « | `.xlsm`, `.xltm` | Microsoft | à faire [F2 ; macros jamais exécutées] | à faire | à faire | à faire | — | »
     - « | `.ods`, `.ots` (ODF) | LibreOffice (et Microsoft) | **couvert F3** (modèle) | **couvert F1** [F2] |
       **couvert F3** (`.ots` produit un `.ods`) | **couvert F3** (copie d'un modèle) |
       `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-bench.test.ts`,
       `tests/unit/formats-robustesse.test.ts` | »
   - (1 suite) §3.3, remplacer `.pptx, .potx, .ppsx` et `.odp, .otp, .fodp` par :
     - « | `.pptx`, `.potx`, `.ppsx` | Microsoft, LibreOffice | **couvert F3** (modèle) | **couvert F1** (texte des
       diapositives) [F3] | **couvert F3** (`.potx` et `.ppsx` produisent un `.pptx`) | **couvert F3** (copie d'un
       modèle) | `tests/integration/formats-presentations.test.ts`, `tests/unit/formats-bench.test.ts`,
       `tests/unit/formats-robustesse.test.ts` ; divergences non relues (dit) | »
     - « | `.odp`, `.otp` | LibreOffice | **couvert F3** (modèle) | **couvert F1** [F3] | **couvert F3** (`.otp`
       produit un `.odp`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-presentations.test.ts`,
       `tests/unit/formats-bench.test.ts` | »
     - « | `.fodp` (ODF à plat) | LibreOffice | à faire [F2] | à faire [F3] | à faire [F3] | à faire [F3] | — | »
     - Aucune extension n'est ajoutée ni retirée : deux lignes sont scindées (`.xltx`, `.fodp`).
   - (1 suite) `docs/STATUS.md`, UC-23 à UC-28, ajouter : « chantier L, mission 2 (intégrée le <date>, `<commit>`) :
     classeurs (`.xlsx`, `.xltx`, `.ods`, `.ots`) et présentations (`.pptx`, `.potx`, `.ppsx`, `.odp`, `.otp`) comme
     modèles, couverts (matrice `docs/formats/MATRICE.md`, qui fait foi) ; contenu actif des classeurs et des
     présentations détecté ; lecture des classeurs bornée ; divergences des présentations PowerPoint non relues (dit) ;
     ouverture réelle dans Excel, Calc, PowerPoint, Impress : recette ».
   - (2) `docs/CONTRACTS.md` : « 2026-09-28 | Module `documents` (L, mission 2) | `TEMPLATE_FORMATS` =
     `['docx','odt','ods','odp','xlsx','pptx']` : un modèle ou un document peut avoir ces formats ;
     `documents.divergences` rend `unavailable` (texte) pour un document `.pptx` (pas de relecture des valeurs) ;
     `documents.inspectFile` d'un classeur : refus `VALIDATION` au-delà de 1 000 000 de cellules (XLSX, classeur entier)
     ou 2 000 000 (ODS, répétitions comprises), remarque sur les noms `_pos.` réservés ; `templateExtensions()` rend 13
     suffixes (`.docx, .dotx, .odt, .ott, .ods, .ots, .xlsx, .xltx, .odp, .otp, .pptx, .potx, .ppsx`) | additif ; un
     appelant qui compare la liste des suffixes à une liste fixe doit être revu (extensions, N : fait en mission 2) ».
   - (3) Registre, **mettre à jour les lignes existantes, sans en créer** (P-1) :
     - `UC23.formats-classeurs-modeles` : état « intégré » + commit d'intégration ; fichiers
       `src/core/spreadsheets/{ods,xlsx-template}.ts`, `src/backend/modules/documents/xlsx.ts`, adaptateur `ods` dans
       `src/backend/modules/documents/odt.ts` (et non `{ods,xlsx}.ts`) ; réutilise `src/core/imports/xlsx.ts` (lecture,
       `maxCells`) et `src/core/connectors/xlsx-sheet.ts` (écriture) ; preuves
       `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-robustesse.test.ts`.
     - `UC23.formats-presentations` : même mise à jour ; fichiers `src/core/presentations/drawingml.ts`,
       `src/backend/modules/documents/pptx.ts`, adaptateur `odp` dans `odt.ts` (et non `{pptx,odp}.ts`) ; preuves
       `tests/integration/formats-presentations.test.ts`, `tests/unit/formats-robustesse.test.ts`.
     - `UC23.contenu-actif` : ajouter « étendu aux classeurs et présentations (toutes les parties XML de `xl/`, `ppt/`,
       actions `ppaction://` hors navigation, contrôles, tableur ODF), mission 2 de L » — **seulement après correction
       de M2R1-L-3 et M2R1-L-4**.
     - `UC23.formats-suites` et `UC40.fournisseurs-documents` : ajouter FMT-2 (partie modèles) et FMT-3, et le champ
       `readsBack` de `DocumentFormatAdapter`.
   - (4) N : déjà fait par N (`7598c63`, `templateExtensions()` et test indépendant de la liste) ; rien à livrer.
4. **Proposition (P-10, M) :** exporter de `src/core/connectors/xlsx-sheet.ts` la règle « dernière ligne remplie »
   (et les plages calculées) pour que L cesse de la recopier (I-1, M2R1-L-7).
5. **Recette.** Installer Calc et Impress sur la machine de recette lèverait plusieurs hypothèses (M2R1-L-3,
   M2R1-L-4, `mc:Choice` vidé, noms `_pos.`).

---

Faits vérifiés : [démontré] (exécution), [lu] (lecture du code). Hypothèses : [hypothèse] ; extrapolations :
[extrapolation]. Propositions : « Correction proposée », « Proposition ». Journaux et essais : `scratchpad/gen/revue-m2r1-L-*`,
`scratchpad/gen/essais-2026-09-28-mission2r1-L.test.ts.txt`.
