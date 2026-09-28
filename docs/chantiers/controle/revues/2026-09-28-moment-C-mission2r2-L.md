# Revue indépendante — chantier L (Formats), relance 2 de la mission 2

- Date : 2026-09-28. Relecteur indépendant, **moment C ciblé** (`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à
  P-10). Revue en lecture seule : aucun fichier du dépôt principal modifié, aucun commit, aucun push. Aucun modèle d'IA
  ni service externe utilisé.
- Branche relue : `origin/claude/chantier-l-formats`.
  - **Tête revue : `fdc2863`** (`git fetch origin` au début et à la fin ; elle n'a pas bougé).
  - Relance : `f749ba8` (fusion de l'assemblage `105bd29`), `2b626bf` (accusé de réception), `4752ec4` (corrections et
    tests), `3618cf9` (limites déclarées, matrice), `fdc2863` (compte rendu).
  - Code propre à L : `git diff 105bd29 fdc2863`, 45 fichiers (toute la mission 2). Relance seule :
    `git diff 2b626bf fdc2863`, 16 fichiers (les 29 autres sont inchangés depuis `609ac13`).
- Assemblage (`origin/claude/cool-curie-c6snmd`) : **`105bd29`** au début ; **`8b5107d`** pendant la revue
  (intégration de la mission 2 de N, tête `7598c63`) ; **`63a330c`** à la fin (intégration de la relance 3 de K, tête
  `b67214d`). Aucun fichier commun avec L. Fusion à blanc et `npm run verify` faits sur **`8b5107d` + L** ; contrôle des
  chevauchements et `npm run check` refaits sur **`63a330c` + L**. Autres branches : K `5a3c5b2` (relance 4, poussée en
  fin de revue), M `422eb77`, N `25c39f0` (relance 2 de N, non intégrée).
- Référentiel : revue précédente `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r1-L.md` (tête `609ac13`,
  M2R1-L-1 à M2R1-L-8) ; LIV-20260928-1545-L (consignée dans `docs/coordination/LIVRAISONS.md` de `8b5107d`) ; fiche
  de L, « Mission 2 — relance 2 » (compte rendu de 15:53Z).
- Méthode :
  - copies de travail temporaires (tête de L ; essais ; deux copies pour les mutations ; fusion à blanc `8b5107d` + L
    par `git merge-tree` puis `git read-tree`, sans commit), supprimées à la fin ;
  - lecture du diff et du code ; `git grep` sur tout `src/` ; revue de chaque expression rationnelle des fichiers
    demandés, essayée avec des entrées fabriquées ;
  - **rejeu des 69 essais** de la revue précédente, les 13 essais « DÉFAUT » inversés (et N3e précisé) ; **31 essais
    nouveaux** ; fichier `gen/essais-2026-09-28-mission2r2-L.test.ts.txt` (100 essais) ;
  - bombes mesurées en processus séparé (tas plafonné à 2 048 Mo, délai de 300 s) ;
  - **102 mutations** (les 69 de la revue précédente, motifs adaptés ; 33 nouvelles pour la relance 2).
- Charge : machine très chargée (autres revues en parallèle, charge moyenne de 10 à 20 pour 4 cœurs). Les temps absolus
  sont majorés ; les rapports de temps quand la taille double restent probants.

## Verdict

**À corriger avant intégration.** Chevauchements : **aucun chevauchement trouvé** (P-3).

- Ce qui est corrigé et prouvé [démontré] :
  - M2R1-L-1 à M2R1-L-4 : corrigés pour tous les cas de la revue précédente. Les 13 essais « DÉFAUT » passent une fois
    inversés. Rejoués tels quels, les 11 essais « DÉFAUT » de la tête échouent tous (contrôle croisé) ;
  - bombes rejouées : aperçu du `.ods` de 2 772 octets en 19 ms ; `.xlsx` de 7 063 et 6 578 octets refusés en français
    en 81 ms ; formule de 128 000 motifs (1 534 octets) inspectée en 106 ms, contre 56 s avant ;
  - motif linéaire : **0 écart** avec l'ancien motif sur 300 000 formules aléatoires ; 100 000 caractères en 3 ms ;
  - fusion `8b5107d` + L : essais X3 et X4 **bloqués** (`template_active_content`) ; `npm run verify` vert ;
  - M2R1-L-5 à M2R1-L-7 : corrigés pour les cas cités ; M2R1-L-8 : sept des huit mutations citées désormais détectées
    (N20 ne l'est toujours pas) ;
  - réutilisations imposées respectées ; aucun fichier hors attribution.
- Ce qui empêche l'intégration (même nature que les préalables M2R1-L-1, M2R1-L-2 et M2R1-L-4) :
  - **M2R2-L-1** : la détection par type déclaré se **contourne** par la casse du nom (Override en majuscules, relation
    dont la casse diffère) et par une partie de contenu nommée `.rels`. Présentation importée **sans confirmation** ;
    extension installée **sans constat bloquant** (fusion, essais X5 et X6) ;
  - **M2R2-L-2** : quatre autres motifs à retour arrière **quadratique**. Aperçu d'un `.xlsx` de 1 625 octets : **64 s**.
    Aperçu d'un `.ods` de 2 756 octets, inspection d'un `.xlsx` de 2 212 octets, relecture d'un `.odt` de 46 Ko : **plus
    de 300 s** chacun (arrêtés) ;
  - **M2R2-L-3** : la borne de `text:s` vaut par élément, pas par document. Inspection d'un `.odt` de 148 Ko : **mémoire
    épuisée**, plantage du processus ; inspection d'un `.ods` de 149 Ko : `RangeError` après 82 s ;
  - **M2R2-L-4** : la correction de M2R1-L-7 est **quadratique**. 80 000 formules matricielles : inspection de 34 s ;
    300 000 (fichier de 3,3 Mo) : plus de 300 s.
- Mineurs : M2R2-L-5 (image SVG comptée comme contenu actif), M2R2-L-6 (feuille ou classeur XLSX profonds : détail
  « Maximum call stack size exceeded »), M2R2-L-7 (ODS : liste à l'avant-dernière ligne, feuille de plus de 1 048 576
  lignes), M2R2-L-8 (bornes ODS appliquées à l'aperçu seulement ; limite déclarée inexacte), M2R2-L-9 (métadonnées d'une
  partie non nommée `.xml`), M2R2-L-10 (neuf mutations non détectées).

## Constats

### Suivi des constats de la revue précédente

| Constat | État à `fdc2863` | Preuve (essais de la revue, tests de L, mutations) |
|---|---|---|
| M2R1-L-1 (bornes en caractères) | **corrigé pour les classeurs** (aperçu ODS et XLSX ; inspection, génération et relecture XLSX) | N3f inversé (refus en 3 à 9 ms) ; bombes rejouées (voir Verdict) ; S15 (19,7 millions de caractères acceptés : inspection de 1,7 s) ; mutations R1, R2, R4 à R7 détectées (R3, R8 à R10 non) ; mais voir **M2R2-L-3** et **M2R2-L-8** |
| M2R1-L-2 (motif quadratique) | **corrigé** | N3d inversé (100 002 caractères : 3,4 ms ; nom défini : 11 ms) ; P3 inversé (66 ms) ; S7a (0 écart sur 300 000) ; S7b (9 entrées piégées de 100 000 caractères : 0 à 18 ms) ; bombe 1 000 000 de motifs (4 068 octets) : 224 ms ; mais voir **M2R2-L-2** |
| M2R1-L-3 (`a:hlinkMouseOver`) | **corrigé** | N1f et P1 inversés ; S6 (fin de paragraphe, image, liste de styles d'un masque) ; X3 inversé sur la fusion ; mutations N6 et R32 détectées |
| M2R1-L-4 (parties non `*.xml`) | **corrigé pour les cas cités, contourné** | N1g, N4, P2, X4 inversés ; S1c, S3, S4, S5, S19 ; mais voir **M2R2-L-1** |
| M2R1-L-5 (profondeur) | **corrigé en grande partie** | N3e et P4 inversés (refus français, plus d'`INTERNAL`) ; S13 : 8 cas sur 10 refusés avec le message de profondeur ; mais voir **M2R2-L-6** |
| M2R1-L-6 (ODS, dernière ligne) | **corrigé pour la ligne 1 048 576** | O1 inversé ; mutations R26, R27 détectées ; mais voir **M2R2-L-7** |
| M2R1-L-7 (formule matricielle) | **corrigé** | O4 inversé ; mutations R28 à R31 détectées (R33 non) ; mais voir **M2R2-L-4** |
| M2R1-L-8 (mutations, bornes) | **corrigé en partie** | N7, N8, N11, N14, N21, N22, N23 détectées (tests de `formats-robustesse-2.test.ts`) ; N20 toujours non détectée ; voir **M2R2-L-10** |

### M2R2-L-1 — [démontré ; hypothèse sur Excel et PowerPoint] À corriger : détection par type déclaré contournée (casse du nom, partie nommée `.rels`)

- **Où.**
  - `src/backend/modules/documents/package.ts:147` (`ooxmlXmlParts`) : `byName.has(name)` compare le nom de l'Override
    et celui de l'entrée **avec la casse**. Or l'OPC (ECMA-376, partie 2) compare les noms de parties sans tenir compte de
    la casse ASCII.
  - `src/backend/modules/documents/xlsx.ts:48-59` (`modelOf`) : la feuille est cherchée par son chemin exact ; une
    relation dont la casse diffère fait **ignorer la feuille en silence** (`.filter((s) => s.xml !== '')`).
  - `src/core/documents/active-content.ts:112` : toute partie nommée `*.rels` est exclue de l'analyse du contenu, même
    hors d'un dossier `_rels/` ; la boucle des relations (`:116`) n'y cherche que des `Relationship`.
- **Preuves.**
  - S1a : diapositive `ppt/slides/slide1.dat` déclarée par `/PPT/SLIDES/SLIDE1.DAT` : action « programme » **non
    signalée** ; même Override en minuscules : signalée.
  - S1b : seconde feuille `xl/feuilles/f2.dat`, relation `feuilles/F2.DAT`, Override `/XL/FEUILLES/F2.DAT` : formule
    DDE **non signalée**, recopiée telle quelle dans le document produit ; la feuille n'est pas lue par L (chemin exact
    introuvable, `xlsx.ts:59`) [lu]. Témoin : relation à la casse exacte → signalée.
  - S2a : feuille `xl/worksheets/sheet2.rels` (type « feuille ») : **lue par L** (son emplacement `{{objectif}}` est
    recensé et remplacé), mais sa formule DDE n'est **pas signalée**. S2b : diapositive `ppt/slides/slide1.rels` : action
    non signalée.
  - Q1 (API) : la présentation de S1a est **importée sans confirmation** ; l'action reste dans la copie conservée.
  - X5 et X6 (fusion `8b5107d` + L) : extension apportant S1a ou S2a : `extensions.inspect` → constats `[]`, action
    `add` ; `extensions.install` → `added` = 1. La règle R-17 (contenu actif toujours bloquant) est contournée.
  - [hypothèse, Excel et PowerPoint absents] les suites résolvent les noms de parties sans casse (règle de l'OPC) et
    lisent une partie nommée `.rels` hors de `_rels/` d'après son type déclaré.
  - Sans contournement : extension déclarée en majuscules (S1c), relations `../` et absolues (S3), type non XML d'une
    feuille lue (S4), entrée ZIP en double (S5), partie déclarée deux fois, dans les deux ordres (S19) : signalées.
- **Correction proposée.**
  - Comparer les noms sans casse : Override, relations et entrées (`ooxmlXmlParts` et `modelOf`) ; ou refuser comme
    problème du fichier une relation qui ne désigne aucune entrée à la casse exacte.
  - Ne traiter comme parties de relations que les `*.rels` d'un dossier `_rels/`, ou passer toute partie analysée aux
    deux analyses.
  - Tester : S1a, S1b, S2a, S2b, Q1, X5, X6 inversés.

### M2R2-L-2 — [démontré] À corriger : quatre motifs à retour arrière quadratique hors du détecteur

- **Où.**
  - `src/core/spreadsheets/ods.ts:153` (`sheetPreviewLines`, aperçu ODS et XLSX) : `.replace(/(\s\|\s)+$/, '')`. Une
    ligne dont des cellules vides séparent deux cellules remplies fait reparcourir la suite depuis chaque position.
  - `src/backend/modules/documents/xlsx.ts:133` (inspection) et `:99` (génération, aperçu) : `.replace(/<[^>]*>/g, '')`
    sur un dessin `xl/drawings/*.xml`, **avant toute analyse**. Un dessin mal formé (`<` sans `>`) est quadratique.
  - `src/backend/modules/documents/xlsx.ts:99` (`outsideCells`, génération et aperçu), second motif :
    `/<(?:\w+:)?(?:odd|even|first)(?:Header|Footer)>([\s\S]*?)<\//g`, appliqué au texte de **toute** entrée de
    `xl/worksheets/` qui contient `{{`, même une entrée qui n'est pas une feuille ni du XML (sans `</`).
  - `src/core/documents/odf.ts:561` (`readOdfControls`, relecture des divergences ODF) : `.replace(/\n+$/, '')` sur une
    valeur de signet `pos:` (jusqu'à 1 000 000 de caractères).
- **Antériorité.** `(\s\|\s)+$` existe depuis `b0fc457` (mission 2) ; les deux motifs de `xlsx.ts` depuis `609ac13`
  (M2-L-10) ; `/\n+$/` depuis FMT-1 (`4feebf5`), **déjà dans l'assemblage**. Aucune revue précédente ne les a relevés.
- **Preuves** (essais S8 à S10, S18, Q2, Q3 ; bombes `gen/revue-m2r2-L-bombes.log`) :
  - S8 : `.xlsx` de 2 079 octets, lignes « A…XFD » : aperçu de 1,3, 1,8, 3,6 s pour 1, 2, 4 lignes. Bombe : 61 lignes
    (borne de 1 000 000 de cellules), **1 625 octets → 63,6 s**. Q3 (API, `documents.previewTemplate`, 4 lignes) : 10 s.
  - S8b : `.ods`, deux cellules séparées par 20 000, 40 000, 80 000 colonnes vides : 1,3, 6,5, 24 s. Bombe :
    1 000 000 de colonnes, **2 756 octets → arrêté après 300 s** ; [extrapolation] environ une heure.
  - S9 : 20 000, 40 000, 80 000 `<` : inspection de 0,55, 1,8, 8,0 s. Q2 (API, `documents.inspectFile`, 80 000) : 26 s.
    Bombe : 1 000 000, **2 212 octets → arrêté après 300 s** ; [extrapolation] environ 20 min.
  - S18 : entrée `xl/worksheets/x.bin` (`{{` puis 10 000, 20 000, 40 000 `<oddHeader>`) : aperçu de 0,5, 1,7, 7,3 s
    (fichier de 3 025 octets à 40 000) ; [extrapolation] 1 000 000 : plus d'une heure.
  - S10 : 10 000, 20 000, 40 000 sauts de ligne : relecture de 0,3, 0,6, 2,0 s. Bombe : 1 000 000, **46 Ko → arrêté
    après 300 s** ; [extrapolation] environ 20 min.
  - Autres motifs essayés, sans défaut : `LIST_PLACEHOLDER_RE`, `PLACEHOLDER_RE`, `EXTERNAL_FUNCTION`, motif ODS
    `DDE|WEBSERVICE`, `_pos.`, `definedNameOf`, encodage déclaré, `~\d+$`, `parseRange`.
- **Correction proposée.** Retirer les cellules vides de fin avant de joindre ; parcourir le dessin et les feuilles
  analysés (ou par `indexOf`) au lieu des deux motifs de `xlsx.ts`, et seulement pour les feuilles lues ; retirer les
  `\n` de fin par une boucle. Tester le temps avec ces entrées (S8, S8b, S9, S10, S18, Q2, Q3 inversés).

### M2R2-L-3 — [démontré] À corriger : `text:s` borné par élément, pas par document (texte, présentation, inspection ODS)

- **Où.**
  - `src/core/documents/odf.ts:229-231` : `text:c` est ramené à 1 000 espaces ; `:239` : le texte d'un paragraphe à
    1 000 000 de caractères. Aucune borne pour la **somme** des paragraphes : `odfParagraphTexts` (`:282`), `odfSlides`
    (`:611`), `odfNestedTexts`, `odfCommentTexts`, `rowText` (`ods.ts:171`).
  - L'inspection ODS n'appelle pas `readOdsSheets` : les bornes de 32 767 et 20 000 000 caractères ne s'y appliquent pas
    (`odt.ts:151-162`, règle de la ligne de liste `ods.ts:184`, aide à la relecture `odt.ts:121`).
  - Un élément `<text:s text:c="1000"/>` de 23 octets donne 1 000 caractères ; la compression ZIP multiplie encore
    (fichier de 148 Ko pour 2,5 milliards de caractères). `text:tab` et `text:line-break` donnent un caractère par
    élément : pas de multiplicateur [lu] (mais voir M2R2-L-2, S10).
- **Preuves** (S12a à S12c ; bombes, tas plafonné à 2 048 Mo) :
  - S12a, S12b, S12c : fichiers de 3,8 à 4,1 Ko : 20 000 000 de caractères acceptés (aperçu ODT et ODP, inspection ODS),
    sans refus.
  - `.odt` de 147 942 octets (2 500 paragraphes) : aperçu de 2,5 milliards de caractères, 42 s, tas 2 071 Mo ;
    **inspection : « FATAL ERROR … JavaScript heap out of memory », code 134, après 138 s**.
  - `.odp` de 148 393 octets : aperçu de 2,5 milliards de caractères, 55 s, tas 2 070 Mo (à la limite).
  - `.ods` de 148 519 octets (une ligne de 2 500 cellules) : inspection → **`RangeError: Invalid string length`** après
    82 s (erreur non traduite).
  - [hypothèse] Le tas du processus principal d'Electron est plafonné vers 4 Go : un fichier de 300 Ko suffirait.
- **Antériorité.** L'ODT (FMT-1, déjà dans l'assemblage) avait ce défaut, en pire : `text:c` n'y est pas borné. La
  relance le réduit sans le fermer. L'ODS et l'ODP (mission 2) ne sont pas intégrés.
- **Correction proposée.** Budget de caractères par partie (comme les classeurs : refus français au-delà de
  20 000 000), partagé par toutes les fonctions de texte ODF, inspection comprise. Tester : S12a à S12c inversés, et le
  fichier de 148 Ko refusé en moins d'une seconde.

### M2R2-L-4 — [démontré] À corriger : plages calculées (M2R1-L-7) vérifiées en temps quadratique

- **Où.** `src/core/spreadsheets/xlsx-template.ts:149` (`inRanges`) parcourt toutes les plages `t="array"` ou
  `t="dataTable"` pour chaque cellule à emplacement (`:239`). Nouveau dans la relance.
- **Preuves.** S11 : n formules matricielles et n cellules à emplacement (un texte partagé) : 10 000, 20 000, 40 000,
  80 000 → 2,3, 3,9, 10,1, 33,6 s. Bombe : 300 000 (3,3 Mo) : **arrêtée après 300 s** ; [extrapolation] 500 000 (sous la
  borne de 1 000 000 de cellules) : plus de 20 min.
- **Correction proposée.** Indexer les plages (par ligne, ou triées), ou borner leur nombre ; test de temps
  (80 000 → moins de 2 s).

### M2R2-L-5 — [démontré] Mineur : image SVG analysée comme partie XML ; « partie illisible » comptée comme contenu actif

- **Où.** `ooxmlXmlParts` retient tout type contenant « xml », donc `image/svg+xml` (`package.ts:139`).
- **Preuve.** S17 : présentation avec `ppt/media/image9.svg` à sous-ensemble DTD interne (export courant d'outils de
  dessin) : `activeContent` = « Partie illisible (… Déclaration de type de document non prise en charge …) : son contenu
  actif n'est pas vérifiable. ». Import sur confirmation ; extension refusée (R-17). SVG simple : rien. Avant la relance,
  le SVG n'était pas lu.
- **Proposition.** Exclure les types `image/*`, ou ne pas compter une image illisible comme contenu actif ; écrire la
  règle dans les limites déclarées.

### M2R2-L-6 — [démontré] Mineur : feuille ou classeur XLSX profonds : détail « Maximum call stack size exceeded »

- **Preuve.** S13 : `xl/workbook.xml` ou une feuille imbriqués sur 20 000 niveaux → `VALIDATION` « Ce fichier n'est pas
  un classeur Excel (.xlsx, .xltx) exploitable. », détail `Maximum call stack size exceeded`. Les huit autres cas
  (textes partagés, types, partie `.dat`, copie, PPTX, DOCX, ODT) portent le message de profondeur.
- **Cause [lu].** `descendants`, récursif, dans `src/core/imports/xlsx.ts:23` (coordination), appelé par `modelOf` et
  `readSheet` avant tout contrôle de L.
- **Correction proposée.** Mesurer la profondeur (`depthExceeds`) du classeur, de ses relations et des feuilles dans
  `modelOf`, avant d'appeler la lecture commune ; ou demander à la coordination un parcours itératif (P-9).

### M2R2-L-7 — [démontré] Mineur : ODS, liste à l'avant-dernière ligne : feuille de plus de 1 048 576 lignes

- **Preuve.** O1 (témoins) : liste à la ligne 1 048 575, trois lignes produites : feuille de **1 048 578** lignes
  (ligne vide après la liste) ou **1 048 577** (liste en dernière ligne), sans problème à l'inspection. `capSheetRows`
  ne raccourcit pas une ligne vide non répétée (`ods.ts:219`).
- **Écart.** Limite déclarée (`formats/documents.ts:76`) : « la feuille garde au plus 1 048 576 lignes ». Le XLSX refuse
  la génération dans ce cas (M2-L-9).
- **Correction proposée.** Refuser la génération quand la liste dépasserait la dernière ligne (comme le XLSX), ou écrire
  la limite exacte.

### M2R2-L-8 — [démontré] Mineur : bornes des classeurs ODS appliquées à l'aperçu seulement

- **Preuve.** S16 : 1 000 lignes × 10 000 cellules répétées : inspection et génération **acceptées** ; aperçu refusé
  (« Classeur trop grand : plus de 2 000 000 cellules… »). Seul l'aperçu appelle `readOdsSheets` (`odt.ts:138`).
- **Écarts.** Limite déclarée (`formats/documents.ts:25`) : « un modèle de classeur de plus de … est refusé avec un
  message ». Fiche de L : « ODS : mêmes bornes ». Texte L-6 (2) de la revue précédente. Pas de risque mémoire ici
  (inspection et génération ne développent pas les répétitions) ; voir M2R2-L-3 pour les caractères.
- **Correction proposée.** Écrire « à l'aperçu » pour l'ODS, ou appliquer la lecture bornée dès l'inspection.

### M2R2-L-9 — [démontré ; hypothèse sur Office] Mineur : métadonnées d'une partie non nommée `.xml`

- **Preuve.** S14 : `docProps/core.dat` déclaré « propriétés principales », auteur « Jeanne Martin » : non relevé à
  l'inspection ; copie « sans métadonnées » : **auteur conservé**.
- **Cause [lu].** `identifyingOf`, `anonymizedCopy` et `unreadableParts` ne lisent que les noms `*.xml`
  (`package.ts:222`, `:240`, `:264`) : même logique que celle corrigée par M2R1-L-4 pour le détecteur.
- **Proposition.** Même sélection des parties (`ooxmlXmlParts`) pour les métadonnées.

### M2R2-L-10 — [démontré] Mineur : neuf mutations non détectées

- **Bornes sans test qui les isole** (les corrections existent et sont justes [lu]) :
  - N20 : borne des cellules répétées **dans une ligne** (le contrôle de fin de ligne suffit aux tests ; une ligne de
    plus de 2 000 000 de cellules n'est pas essayée) ;
  - R3 : budget de caractères ODS jamais décompté (aucun test à plusieurs lignes sous 20 000 000 chacune et au-dessus
    ensemble) ;
  - R8, R9, R10 : bornes de 1 000 000 de caractères (paragraphe, valeur relue, cellule ODF) : les tests restent sous
    la borne (40 000 caractères).
- **Types déclarés** : R17 (Default ignoré), R19 (casse de l'extension), R20 (type non XML analysé) : les tests de L
  n'essaient que l'Override. Les essais S1c, S3, S4 de la revue couvrent ces cas.
- **R33** : plage inversée (`B2:A1`) non normalisée : aucun test.
- **Équivalentes (sans objet)** : N25, N26. La borne commune de 256 niveaux (`package.ts:173`) s'applique avant
  `drawingDepthProblem` (`drawingml.ts:23`), même algorithme, même borne : ce dernier contrôle ne peut plus se déclencher
  (I-6).
- **Correction proposée.** Un test par borne, avec le message exact ; reprendre S1c, S3, S4 (et une image PNG déclarée
  `image/png`, jamais analysée) comme tests de L ; retirer `drawingDepthProblem` ou le documenter comme redondant.

### Informations (aucune action demandée à L)

- **I-1 [démontré].** Contrôle automatique : `SYMBOLE_DOUBLE` « `MAX_CELL_CHARS` déclaré par L dans `ods.ts` et
  `xlsx-template.ts` ». Même chantier, même valeur (32 767) : pas un chevauchement ; une constante commune suffirait.
- **I-2 [démontré].** Profondeur : la borne de 256 niveaux s'applique désormais à **tout** format lu (DOCX et ODT
  compris, `package.ts:173`) : changement de comportement à écrire au contrat (voir texte L-6 (2)).
- **I-3 [démontré].** S4 : diapositive `.dat` déclarée `application/octet-stream` : non analysée. [hypothèse]
  PowerPoint ne l'ouvre pas comme diapositive. Aucune action.
- **I-4 [démontré, sous charge].** F6 (50 000 noms, 300 000 textes partagés) : inspection de 17,4 s ; N3c (200 000 noms) :
  8,3 + 3,2 + 2,1 s. Comparables à la revue précédente.
- **I-5 [lu].** Compte rendu de L : « 114 fichiers (1 ignoré), 1 290 tests (4 ignorés), e2e 59 (1 ignoré) ». Mesuré :
  identique.
- **I-6 [lu, démontré par N25 et N26].** `drawingDepthProblem` (`drawingml.ts:23`) refait `depthExceeds` (`xml.ts`) avec
  la même borne, après lui : code redondant dans les fichiers de L (pas un chevauchement).

## Mutations

Référence : 17 fichiers de tests ciblés (les 16 de la revue précédente et `tests/unit/formats-robustesse-2.test.ts`),
**332 tests réussis**. Chaque fichier modifié est restauré après la mutation (copies vérifiées propres à la fin).
Script : `gen/revue-m2r2-L-mutations.py` (seconde copie : `-w2.py`) ; journaux : `gen/revue-m2r2-L-mutations-1.log`
(M1 à M7, nombre d'échecs entre parenthèses), `-2.log` et `-3.log` (option `--bail=1` : arrêt au premier échec, pour
tenir le temps sur une machine chargée ; le nombre d'échecs n'y est pas significatif), `-reference.log`. Motifs adaptés
au code de la relance : M4, M10, M16, M21, N6, N10, N12 (même intention). N4 est détectée par blocage (délai de 480 s).
Préfixe R : corrections de la relance 2.

| # | Mutation | Fichier | Résultat |
|---|---|---|---|
| M1 | XLSX : valeur `=`, `+`, `-`, `@` écrite comme formule | `xlsx-template.ts` | détectée (2) |
| M2 | ODS : valeur = écrite comme formule (table:formula) | `odt.ts` | détectée (1) |
| M3 | XLSX : ligne de liste non dernière acceptée | `xlsx-template.ts` | détectée (4) |
| M4 | XLSX : formule dans la ligne de liste acceptée | `xlsx-template.ts` | détectée (2) |
| M5 | XLSX : noms _pos. du modèle non retirés | `xlsx-template.ts` | détectée (2) |
| M7 | XLSX : valeur relue = cellule entière (texte du modèle ignoré) | `xlsx-template.ts` | détectée (3) |
| M8 | XLSX : une seule ligne de liste écrite | `xlsx-template.ts` | détectée |
| M9 | XLTX : type du paquet non converti | `xlsx.ts` | détectée |
| M10 | XLSX : feuilles non lues par le détecteur (parties choisies par nom, sans les feuilles) | `xlsx.ts` | détectée |
| M11 | XLSX : export sans retrait (docProps/core.xml conservé) | `xlsx.ts` | détectée |
| M13 | PPTX : readsBack vrai | `pptx.ts` | détectée |
| M14 | service : contrôle readsBack retiré | `service.ts` | détectée |
| M15 | PPTX/POTX/PPSX : type du paquet non converti | `pptx.ts` | détectée |
| M16 | PPTX : aucune partie lue par le détecteur | `pptx.ts` | détectée |
| M17 | PPTX : export sans retrait | `pptx.ts` | détectée |
| M18 | PPTX : notes de l’orateur non traitées | `pptx.ts` | détectée |
| M19 | détecteur : liaison DDE non signalée | `active-content.ts` | détectée |
| M20 | détecteur : connexion de données non signalée | `active-content.ts` | détectée |
| M21 | détecteur : formule externe (DDE, WEBSERVICE) non signalée | `active-content.ts` | détectée |
| M22 | détecteur : objets incorporés xl/ et ppt/ non signalés | `active-content.ts` | détectée |
| M23 | détecteur : macros xl/vbaProject.bin et ppt/vbaProject.bin non signalées | `active-content.ts` | détectée |
| M24 | détecteur : feuilles de macros Excel 4.0 non signalées | `active-content.ts` | détectée |
| M25 | détecteur : liaison OLE non signalée | `active-content.ts` | détectée |
| M26 | détecteur ODS : formule DDE/WEBSERVICE non signalée | `active-content.ts` | détectée |
| M27 | détecteur ODS : plage liée à une base non signalée | `active-content.ts` | détectée |
| M28 | métadonnées : auteurs des commentaires XLSX non détectés | `library.ts` | détectée |
| M29 | métadonnées : auteurs des commentaires XLSX détectés mais non retirés | `library.ts` | détectée |
| M30 | métadonnées : personnes et auteurs PPTX non retirés | `library.ts` | détectée |
| M31 | ODS : règle de la ligne de liste retirée | `odt.ts` | détectée |
| M32 | ODS : feuille non ramenée à 1 048 576 lignes | `odt.ts` | détectée |
| M33 | ODP : aperçu sans découpage par diapositive | `odt.ts` | détectée |
| M34 | ODS : répétitions non bornées (MAX_REPEAT retiré) | `ods.ts` | détectée |
| N1 | _pos. : casse exacte au retrait (isReservedName) | `xlsx-template.ts` | détectée |
| N2 | _pos. : nom brut au retrait (entités non décodées) | `xlsx-template.ts` | détectée |
| N3 | _pos. : avertissement d’inspection retiré | `xlsx.ts` | détectée |
| N4 | relecture : motif à retour arrière rétabli (extractValue) | `xlsx-template.ts` | détectée (délai dépassé) |
| N5 | ppaction : programme et macro traités comme navigation | `active-content.ts` | détectée |
| N6 | ppaction : seul hlinkClick lu (survol et hlinkMouseOver ignorés) | `active-content.ts` | détectée |
| N7 | ppaction : casse exacte | `active-content.ts` | détectée |
| N8 | ppaction : espaces non retirés | `active-content.ts` | détectée |
| N9 | ppaction : contrôle p:control non signalé | `active-content.ts` | détectée |
| N10 | ppaction : PPTX, diapositives non lues (relations et types seulement) | `pptx.ts` | détectée |
| N11 | ppaction : espaces de noms stricts DrawingML retirés | `active-content.ts` | détectée |
| N12 | DDE : feuille hors xl/worksheets/ (retour au filtre par nom de la mission 2) | `xlsx.ts` | détectée |
| N13 | DDE : noms définis non analysés | `active-content.ts` | détectée |
| N14 | DDE : espace de noms strict SpreadsheetML retiré | `active-content.ts` | détectée |
| N15 | absPath : non détecté | `library.ts` | détectée |
| N16 | absPath : non retiré | `library.ts` | détectée |
| N17 | fileSharing userName : règle retirée | `library.ts` | détectée |
| N18 | révisions partagées : règle headers retirée | `library.ts` | détectée |
| N19 | MAX_ODS_CELLS : borne très haute | `ods.ts` | détectée |
| N20 | MAX_ODS_CELLS : cellules répétées non comptées | `ods.ts` | **non détectée** |
| N21 | MAX_ODS_CELLS : budget jamais décompté (borne par ligne seulement) | `ods.ts` | détectée |
| N22 | TEMPLATE_MAX_CELLS : total du classeur non contrôlé | `xlsx-template.ts` | détectée |
| N23 | TEMPLATE_MAX_CELLS : readSheet appelé sans maxCells (borne par défaut 2 000 000) | `xlsx-template.ts` | détectée |
| N24 | TEMPLATE_MAX_CELLS : borne très haute | `xlsx-template.ts` | détectée |
| N25 | profondeur DrawingML : contrôle retiré | `pptx.ts` | non détectée — **équivalente** (contrôle redondant, I-6) |
| N26 | profondeur DrawingML : 256 → 1e9 | `drawingml.ts` | non détectée — **équivalente** (contrôle redondant, I-6) |
| N27 | en-tête ou pied de page : problème retiré | `xlsx-template.ts` | détectée |
| N28 | tableau Excel : problème retiré | `xlsx-template.ts` | détectée |
| N29 | dernière ligne du tableur : problème retiré | `xlsx-template.ts` | détectée |
| N30 | dernière ligne du tableur : génération non bornée | `xlsx-template.ts` | détectée |
| N31 | cellule calculée visée par un emplacement : problème retiré | `xlsx-template.ts` | détectée |
| N32 | zone de texte : problème retiré | `xlsx.ts` | détectée |
| N33 | compte rendu de génération : emplacements hors cellules non signalés | `xlsx.ts` | détectée |
| N34 | ligne remplie : une formule ne compte plus | `xlsx-template.ts` | détectée |
| N35 | ODS : ligne remplie au texte seulement (règle d’origine) | `ods.ts` | détectée |
| N36 | ODS : formule de la ligne de liste acceptée | `ods.ts` | détectée |
| N37 | message : accord « attendue » retiré | `odt.ts` | détectée |
| R1 | ODS : borne par cellule (32 767) retirée | `ods.ts` | détectée |
| R2 | ODS : budget de caractères non contrôlé | `ods.ts` | détectée |
| R3 | ODS : budget de caractères jamais décompté | `ods.ts` | **non détectée** |
| R4 | ODS : lignes répétées non comptées dans les caractères | `ods.ts` | détectée |
| R5 | XLSX : borne par cellule (32 767) retirée | `xlsx-template.ts` | détectée |
| R6 | XLSX : borne du classeur en caractères retirée | `xlsx-template.ts` | détectée |
| R7 | text:c : borne de 1 000 espaces portée à 2 milliards | `odf.ts` | détectée |
| R8 | paragraphe ODF : borne de 1 000 000 de caractères retirée | `odf.ts` | **non détectée** |
| R9 | relecture ODF : bornes des valeurs retirées | `odf.ts` | **non détectée** |
| R10 | texte d’une cellule ODF : borne retirée | `odf.ts` | **non détectée** |
| R11 | DDE : apostrophe avant « | » non sautée | `active-content.ts` | détectée |
| R12 | DDE : guillemet devant le nom accepté | `active-content.ts` | détectée |
| R13 | DDE : forme apostrophe puis point d’exclamation non reconnue | `active-content.ts` | détectée |
| R14 | DDE : fonctions WEBSERVICE, RTD, CALL non repérées | `active-content.ts` | détectée |
| R15 | DDE : apostrophe après « | » non sautée | `active-content.ts` | détectée |
| R16 | types déclarés : Override ignoré | `package.ts` | détectée |
| R17 | types déclarés : Default ignoré | `package.ts` | **non détectée** |
| R18 | types déclarés : parties lues par L (relations) ignorées | `package.ts` | détectée |
| R19 | types déclarés : extension comparée avec la casse | `package.ts` | **non détectée** |
| R20 | types déclarés : filtre « xml » retiré (toute partie déclarée analysée) | `package.ts` | **non détectée** |
| R21 | détecteur : retour au filtre `.xml` sur le nom | `active-content.ts` | détectée |
| R22 | profondeur : borne commune portée à 10⁹ | `xml.ts` | détectée |
| R23 | profondeur : contrôle du détecteur retiré | `active-content.ts` | détectée |
| R24 | profondeur : contrôle des métadonnées retiré | `library.ts` | détectée |
| R25 | profondeur : contrôle des parties lues par les adaptateurs retiré | `package.ts` | détectée |
| R26 | ODS : liste à la dernière ligne du tableur acceptée | `ods.ts` | détectée |
| R27 | ODS : numéro de ligne sans les répétitions | `ods.ts` | détectée |
| R28 | XLSX : plages calculées non relevées | `xlsx-template.ts` | détectée |
| R29 | XLSX : cellule couverte par une plage calculée non signalée | `xlsx-template.ts` | détectée |
| R30 | XLSX : ligne de liste dans une plage calculée acceptée | `xlsx-template.ts` | détectée |
| R31 | XLSX : table de données (dataTable) non relevée | `xlsx-template.ts` | détectée |
| R32 | détecteur : hlinkMouseOver seul ignoré | `active-content.ts` | détectée |
| R33 | XLSX : plage inversée non normalisée (parseRange) | `xlsx-template.ts` | **non détectée** |

Bilan : **102 mutations exécutées ; 91 détectées ; 11 non détectées**, dont 2 équivalentes (N25, N26) et 9 manques de
tests (N20, R3, R8, R9, R10, R17, R19, R20, R33 : M2R2-L-10). Des 8 mutations non détectées de la revue précédente,
7 le sont désormais (N7, N8, N11, N14, N21, N22, N23).

## Chevauchements

- `node scripts/controle/check-overlaps.mjs --chantier L`, depuis une copie de l'assemblage `8b5107d`, puis de
  `63a330c` : 0 bloquant nouveau, 0 connu, **1 à examiner** (`SYMBOLE_DOUBLE` `MAX_CELL_CHARS`, conclusion : I-1, même
  chantier), 0 information ; L : 21 commits non intégrés ; **« aucun chevauchement trouvé »**, sortie 0 les deux fois.
- `git diff 105bd29 8b5107d` (45 fichiers, mission 2 de N) et `git diff 8b5107d 63a330c` (16 fichiers, relance 3 de K) :
  aucun fichier en commun avec L.
- `--statique` sur `8b5107d`, `63a330c` et `fdc2863` : « aucun chevauchement trouvé », sortie 0.
- Les 45 fichiers de `git diff 105bd29 fdc2863` sont tous dans « Fichiers attribués » de la fiche de L
  (`src/core/documents/**` comprend `xml.ts`, où L ajoute `depthExceeds`).
- Aucun fichier de la coordination (`src/core/imports/**`, `src/backend/util/**`, `docs/coordination/**`,
  `docs/STATUS.md`, `docs/CONTRACTS.md`, `docs/conception/**`, `scripts/**`, `package*.json`), de K
  (`src/core/access/**`), de M (`src/core/connectors/**`, `src/core/providers/**`) ni de N (`src/core/extensions/**`,
  `src/backend/modules/extensions/**`) n'est modifié.
- `git merge-tree --write-tree` de `fdc2863` avec K `b67214d` puis `5a3c5b2`, M `422eb77`, N `25c39f0` : sortie 0, sans
  conflit ; aucun fichier commun.
- Réutilisations imposées [lu, `git grep` sur `fdc2863`] : `readSheet` appelé par l'import, les connecteurs et
  `xlsx-template.ts:195` seulement ; `editSheetXml` par les connecteurs et `xlsx-template.ts:396` ; un seul détecteur
  (`findActiveContent`, `findOdfActiveContent`) ; un seul ZIP (`src/backend/util/zip.ts`) ; un seul analyseur XML
  (`src/core/documents/xml.ts`). `src/core/imports/xlsx.ts` non modifié.
- **Verdict (P-3) : aucun chevauchement trouvé.**

## Commandes et résultats

| Commande (copie temporaire) | Résultat |
|---|---|
| `npm run verify`, tête `fdc2863` | sortie 0 ; typage vert ; frontières « conformes » ; « aucun chevauchement trouvé » ; **114 fichiers (113 réussis, 1 ignoré), 1 290 tests réussis, 4 ignorés** ; **e2e : 59 réussis, 1 ignoré** (6,5 min) ; total 10 min 12 s ; `gen/revue-m2r2-L-verify-fdc2863.log` |
| Fusion à blanc assemblage `8b5107d` + L : `git merge-tree --write-tree` (arbre `51a359f`, sans conflit), `git read-tree -u --reset`, `npm run verify` | sortie 0 ; frontières conformes ; « aucun chevauchement trouvé » ; **116 fichiers (115 réussis, 1 ignoré), 1 320 tests réussis, 4 ignorés** ; **e2e : 60 réussis, 1 ignoré** (7,4 min) ; total 12 min 48 s ; `gen/revue-m2r2-L-fusion-verify.log` |
| Même fusion : `tests/integration/extensions-formats.test.ts` (N) et essais X1 à X6 | **13 réussis** (6 + 7) ; X1, X1b, X2, X3, X4 : `template_active_content`, action `refused` ; X5, X6 : constats `[]`, action `add`, installés (défauts M2R2-L-1) ; `gen/revue-m2r2-L-fusion-extensions.log` |
| `git merge-tree --write-tree fdc2863` avec K `b67214d` puis `5a3c5b2`, M `422eb77`, N `25c39f0` | sortie 0, sans conflit (arbres `5b0961c`, `d8184ac`, `d8d0f7b`, `a7f1e37`) |
| Assemblage final `63a330c` + L (`git merge-tree` : arbre `6098d19`, sans conflit) : `npm run check` | **sortie 0** ; frontières conformes ; « aucun chevauchement trouvé » ; **117 fichiers (116 réussis, 1 ignoré), 1 329 tests réussis, 4 ignorés** (3 min) ; e2e non relancés (aucun fichier commun ; `npm run verify` complet fait sur `8b5107d` + L) ; `gen/revue-m2r2-L-fusion-63a330c-check.log` |
| `node scripts/controle/check-overlaps.mjs --chantier L` (copies de `8b5107d`, puis de `63a330c`) | sortie 0 ; 0 bloquant, 0 connu, 1 à examiner (I-1), 0 information ; « aucun chevauchement trouvé » les deux fois ; `gen/revue-m2r2-L-overlaps-chantier-L.log`, `-chantier-L-63a330c.log` |
| `--statique` (`8b5107d`, `63a330c`, `fdc2863`) | sortie 0 ; « aucun chevauchement trouvé » ; `gen/revue-m2r2-L-overlaps-statique-*.log` |
| `npm run formats:matrice`, puis `npx vitest run tests/unit/formats-matrix.test.ts` | sortie 0 ; 10 tests réussis (deux fois) ; MD5 de `docs/formats/MATRICE.md` `289120da5fb4f753a67dec53a313c85c` avant et après ; `git status` vide ; `gen/revue-m2r2-L-matrice.log` |
| `npm run licenses` | sortie 0 ; `package.json` et `package-lock.json` identiques à l'assemblage ; `gen/revue-m2r2-L-licenses.log` |
| Migrations | aucune ajoutée ni modifiée (`git diff 105bd29 fdc2863`) ; `migrations-frozen.test.ts` vert dans les deux `npm run verify` |
| Essais de la revue précédente rejoués tels quels, tête `fdc2863` (4 fichiers, 64 essais) | **11 échecs** (les 11 essais « DÉFAUT » de la tête), 53 réussis : contrôle croisé ; `gen/revue-m2r2-L-essais-origine.log` |
| Essais rejoués et inversés + Q1 à Q3, tête `fdc2863` : `zz-revue-m2r2-L` (51), `-msg` (1), `-ods` (4), `-api` (11) | **67 réussis** ; `gen/revue-m2r2-L-essais-rejeu.log` |
| Essais nouveaux S1a à S19 (`zz-revue-m2r2-L-s`, 26) | **26 réussis** (les « DÉFAUT » constatent les défauts) ; `gen/revue-m2r2-L-essais-s.log`, `-s-2.log` (S16, S17), `-s-3.log` (S18), `-s-4.log` (S19) |
| Bombes (esbuild puis `node --max-old-space-size=2048`, délai de 300 s), 16 cas | voir M2R2-L-2 à M2R2-L-4 et Verdict ; `gen/revue-m2r2-L-bombes.log` |
| Mutations (102), référence 17 fichiers, 332 tests (deux copies en parallèle) | **91 détectées, 11 non détectées** (2 équivalentes) ; `gen/revue-m2r2-L-mutations*.log`, script `gen/revue-m2r2-L-mutations.py`, tableau `gen/revue-m2r2-L-mutations-table.md` |

## Non vérifié

- **Ouverture réelle dans Excel, Calc, PowerPoint, Impress** (non installés) : résolution sans casse des noms de parties
  et lecture d'une partie `.rels` hors `_rels/` (M2R2-L-1) ; SVG à DTD interne (M2R2-L-5) ; feuille ODS de plus de
  1 048 576 lignes (M2R2-L-7) ; propriétés lues dans `docProps/core.dat` (M2R2-L-9).
- Temps au-delà de 300 s (M2R2-L-2, M2R2-L-4) : extrapolés, non exécutés.
- e2e sur l'assemblage final `63a330c` + L : non exécutés (`npm run check` seulement ; `npm run verify` complet sur
  `8b5107d` + L).
- Plafond mémoire du processus principal d'Electron : non mesuré (Node, tas de 2 048 Mo).
- Code rendu par l'API pour la `RangeError` de l'inspection ODS (M2R2-L-3) : non exécuté (bombe par l'adaptateur).
- `npm run verify` sous Windows.

## Demandes au coordinateur

1. **Ne pas intégrer L en l'état.** Relancer L avec M2R2-L-1 à M2R2-L-4 (préalables) et M2R2-L-5 à M2R2-L-10
   (recommandés). Les essais « DÉFAUT » de `gen/essais-2026-09-28-mission2r2-L.test.ts.txt` (S, Q, X5, X6) peuvent
   servir de tests une fois inversés. Tout le reste de la relance est vérifié et peut être gardé tel quel.
2. **Assemblage.** Deux défauts sont déjà dans l'assemblage depuis FMT-1 (ODT) : `/\n+$/` de la relecture ODF
   (M2R2-L-2) et `text:s` non borné (M2R2-L-3, en pire). La prochaine relance de L peut les corriger au même endroit
   (fichiers de L) ; aucune autre action.
3. **Prévenir N (P-9)** : aucune modification de N requise. La règle R-17 dépend du détecteur de L ; X5 et X6 se
   corrigent chez L.
4. **Information pour la coordination (P-9, facultatif)** : `descendants` de `src/core/imports/xlsx.ts:23` est récursif
   (M2R2-L-6). L peut contrôler la profondeur avant l'appel ; un parcours itératif protégerait aussi l'import de projets.
5. **Textes de report L-6** (à appliquer à l'intégration, après la relance ; ils remplacent ceux de la revue
   précédente ; les passages modifiés sont indiqués) :
   - (1) `docs/conception/FORMATS.md` §3.2 (lignes `.xlsx`, `.xlsm, .xltx, .xltm` et `.ods, .ots`) et §3.3 (lignes
     `.pptx, .potx, .ppsx` et `.odp, .otp, .fodp`) : **textes de la revue précédente inchangés**, sauf l'ajout de
     `tests/unit/formats-robustesse-2.test.ts` juste après `tests/unit/formats-robustesse.test.ts` dans les preuves des
     lignes `.xlsx`, `.ods`, `.ots` et `.pptx`, `.potx`, `.ppsx`. Aucune extension ajoutée ni retirée ; deux lignes scindées (`.xltx`, `.fodp`).
   - (1 suite) `docs/STATUS.md`, UC-23 à UC-28, ajouter : « chantier L, mission 2 (intégrée le <date>, `<commit>`) :
     classeurs (`.xlsx`, `.xltx`, `.ods`, `.ots`) et présentations (`.pptx`, `.potx`, `.ppsx`, `.odp`, `.otp`) comme
     modèles, couverts (matrice `docs/formats/MATRICE.md`, qui fait foi) ; contenu actif des classeurs et des
     présentations détecté (parties analysées selon leur type déclaré) ; lecture des classeurs bornée (cellules et
     caractères ; XLSX à l'inspection, à l'aperçu, à la génération et à la relecture ; ODS à l'aperçu) ; divergences des
     présentations PowerPoint non relues (dit) ; ouverture réelle dans Excel, Calc, PowerPoint, Impress : recette ».
     *Modifié : type déclaré, caractères, portée des bornes.*
   - (2) `docs/CONTRACTS.md` : « 2026-09-28 | Module `documents` (L, mission 2) | `TEMPLATE_FORMATS` =
     `['docx','odt','ods','odp','xlsx','pptx']` : un modèle ou un document peut avoir ces formats ;
     `documents.divergences` rend `unavailable` (texte) pour un document `.pptx` (pas de relecture des valeurs) ; lecture
     des classeurs bornée, refus `VALIDATION` en français : XLSX (inspection, aperçu, génération, relecture) au-delà de
     1 000 000 de cellules (classeur entier), de 20 000 000 de caractères ou de 32 767 caractères dans une cellule ; ODS
     (aperçu, `documents.previewTemplate`) au-delà de 2 000 000 de cellules (répétitions comprises), de 20 000 000 de
     caractères ou de 32 767 caractères dans une cellule ; tout format, DOCX et ODT compris : refus `VALIDATION` d'une
     partie imbriquée sur plus de 256 niveaux ; remarque sur les noms `_pos.` réservés ; `templateExtensions()` rend 13
     suffixes (`.docx, .dotx, .odt, .ott, .ods, .ots, .xlsx, .xltx, .odp, .otp, .pptx, .potx, .ppsx`) | additif, sauf la
     borne de profondeur (plus stricte pour tous les formats) ; un appelant qui compare la liste des suffixes à une liste
     fixe doit être revu (extensions, N : fait en mission 2) ». *Modifié : l'ancien texte attribuait la borne ODS à
     `documents.inspectFile` (inexact, M2R2-L-8) ; caractères et profondeur ajoutés. À ajuster si la relance change la
     portée des bornes (M2R2-L-3, M2R2-L-8).*
   - (3) Registre, **mettre à jour les lignes existantes, sans en créer** (P-1) :
     - `UC23.formats-classeurs-modeles` : état « intégré » + commit d'intégration ; fichiers
       `src/core/spreadsheets/{ods,xlsx-template}.ts`, `src/backend/modules/documents/xlsx.ts`, adaptateur `ods` dans
       `src/backend/modules/documents/odt.ts` (et non `{ods,xlsx}.ts`) ; réutilise `src/core/imports/xlsx.ts` (lecture,
       `maxCells`) et `src/core/connectors/xlsx-sheet.ts` (écriture) ; preuves
       `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-robustesse.test.ts`,
       `tests/unit/formats-robustesse-2.test.ts`. *Modifié : dernière preuve.*
     - `UC23.formats-presentations` : même mise à jour ; fichiers `src/core/presentations/drawingml.ts`,
       `src/backend/modules/documents/pptx.ts`, adaptateur `odp` dans `odt.ts` (et non `{pptx,odp}.ts`) ; preuves
       `tests/integration/formats-presentations.test.ts`, `tests/unit/formats-robustesse.test.ts`,
       `tests/unit/formats-robustesse-2.test.ts`. *Modifié : dernière preuve.*
     - `UC23.contenu-actif` : ajouter « étendu aux classeurs et présentations (toute partie XML selon son type déclaré ou
       lue par L, quel que soit son nom ; actions `ppaction://` hors navigation portées par tout élément DrawingML ;
       contrôles ; tableur ODF), mission 2 de L » — **seulement après correction de M2R2-L-1**. *Modifié : portée et
       condition.*
     - `UC23.formats-suites` et `UC40.fournisseurs-documents` : ajouter FMT-2 (partie modèles) et FMT-3, et le champ
       `readsBack` de `DocumentFormatAdapter`. *Inchangé.*
   - (4) N : déjà fait par N (`7598c63`, intégré dans `8b5107d`) ; rien à livrer. *Inchangé.*
6. **Recette.** Excel et PowerPoint lèveraient les hypothèses de M2R2-L-1 (noms sans casse, partie `.rels` hors
   `_rels/`) ; Calc celles de M2R2-L-7.

---

Faits vérifiés : [démontré] (exécution), [lu] (lecture du code). Hypothèses : [hypothèse] ; extrapolations :
[extrapolation]. Propositions : « Correction proposée », « Proposition ». Journaux et essais :
`scratchpad/gen/revue-m2r2-L-*`, `scratchpad/gen/essais-2026-09-28-mission2r2-L.test.ts.txt`.
