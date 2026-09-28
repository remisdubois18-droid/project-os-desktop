# Revue indépendante — chantier L (Formats), préalables de la relance 5 de la mission 2 (et suite d'EC-49)

- Date : 2026-09-28. Relecteur indépendant, **moment C ciblé** (`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à
  P-10). Revue en lecture seule : aucun fichier du dépôt principal modifié, aucun commit ni branche poussés, aucun message
  à une session. Aucun modèle d'IA ni service externe utilisé.
- Branche relue : `origin/claude/chantier-l-formats`.
  - **Tête revue pour les préalables : `ada12cb`** (`3bc7a4f` : accusé LIV-20260928-2035-L et fusion de l'assemblage
    `eb4d777` ; `0d83e70` : M2R4-L-1, M2R4-L-2 (b), M2R4-L-3 ; `ada12cb` : test direct de la borne des types). Code propre
    aux préalables : `git diff 3bc7a4f ada12cb`, 5 fichiers (3 sources, 2 tests ; aucun document).
  - **La branche a avancé** pendant la revue (`git fetch origin` à 20:55Z et 21:14Z) : `a2e9ae3` (20:53Z, suite d'EC-49 :
    `xml.ts`, `package.ts`, `docx.ts`, `odt.ts`, `pptx.ts`, `xlsx.ts`, `odf.ts`, `src/core/formats/documents.ts`, tests
    `formats-robustesse-3`, `-4`, `-5` (attentes de message), `formats-robustesse-6.test.ts` (nouveau), matrice) et
    `6ff374c` (20:54Z, compte rendu, fiche seulement : vérifié, `git diff a2e9ae3 6ff374c --stat` = 1 fichier). À la
    demande de la coordination (message reçu pendant la revue), ces commits sont revus dans une **section séparée**
    (« EC-49 (a2e9ae3) »), avec leur propre verdict ; le verdict principal porte sur `ada12cb`.
  - Journal de L : « LIV-20260928-2035-L reçu » inscrit à 20:37Z (`3bc7a4f`) ; le compte rendu des préalables et de la
    suite est dans `6ff374c` seulement (la fiche à `ada12cb` ne décrit pas encore les préalables). Préalables en deux
    commits (`0d83e70` puis `ada12cb`) au lieu d'un : dit par L dans `6ff374c`, sans effet sur la revue.
- Assemblage (`origin/claude/cool-curie-c6snmd`) : **`a689ae5`** au début (relance 6 de K intégrée,
  LIV-20260928-2035-L consignée ; `git diff eb4d777 a689ae5` : aucun fichier commun avec L) ; **`352df9e`** au
  `git fetch origin` final (21:36Z : complément de clôture de la mission 2 de K, 12 fichiers, aucun commun avec L ;
  lignes du registre, d'EC-49 et de `FORMATS.md` visées par les textes L-6 inchangées). Sur `352df9e` :
  `git merge-tree --write-tree` avec `ada12cb` et avec `6ff374c` sans conflit ; `--chantier L` et `--statique` :
  « aucun chevauchement trouvé » (`gen/revue-m2r5-L-merge-tree-352df9e.log`, `-overlaps-*-352df9e.log`).
  Les fusions à blanc et `npm run verify` sont faits sur `a689ae5`.
- Référentiel : `CLAUDE.md` ; demande `gen/msg_L_m2r5.final.txt` (LIV-20260928-2035-L) ; revue précédente
  `revues/2026-09-28-moment-C-mission2r4-L.md` (M2R4-L-1 à M2R4-L-3 ; point 5 des demandes : textes L-6) et ses 141
  essais ; revues antérieures de L ; `docs/conception/FORMATS.md`, `docs/formats/MATRICE.md`, `docs/CONTRACTS.md`,
  `docs/STATUS.md`, `docs/coordination/ECARTS.md` (EC-31, EC-49), registre ; fiche `docs/chantiers/L-formats.md`.
- Méthode :
  - copies détachées `scratchpad/rv-l-m2r5-*` : tête `ada12cb` ; fusion à blanc `a689ae5` + `ada12cb` (commit local
    `fcc4a6d`) ; assemblage `a689ae5` seul (témoins) ; `6ff374c` (EC-49) ; fusion à blanc `a689ae5` + `6ff374c` (commit
    local `13ecf22`) ; deux copies de mutations (`ada12cb`, `a2e9ae3`) ; toutes liées au `node_modules` du dépôt,
    supprimées à la fin ;
  - lecture du diff et du code ; `git grep` des appels `parseXml`, `rawElementsExceed`, `_rels`, `[Content_Types]` ;
    balayage des expressions rationnelles (128 littéraux à `ada12cb`, 129 à `a2e9ae3`) ;
  - **rejeu des 141 essais** de la revue précédente (tels quels, puis U3f inversé) ; **21 essais nouveaux** (parties W,
    RACINE, Y, marges des modèles réels) ; fichier `gen/essais-2026-09-28-mission2r5-L.test.ts.txt` (162 essais) ;
  - bombes en processus séparé (génération dans un processus, mesure dans un autre, tas plafonné à 2 048 Mo, délai de
    300 s) : 14 cas et un témoin sur `ada12cb`, 25 cas sur `a2e9ae3` ;
  - mutations : 16 sur `git diff 3bc7a4f ada12cb` (préfixe W, et N20, V37 rejouées), 20 sur `git diff ada12cb a2e9ae3`
    (préfixe E).
- Charge : machine très chargée (autres revues, un processus étranger à 75 % d'un cœur depuis 13:17) : charge moyenne de
  10 à 24 pour 4 cœurs, 16 Go de mémoire. Les temps absolus sont majorés.

## Verdict — préalables (`ada12cb`)

**À corriger avant intégration** — un seul constat, nouveau (M2R5-L-1 : régression de l'assemblage, correctif d'un
caractère à deux endroits). Les trois préalables sont **faits et prouvés**. Chevauchements : **aucun chevauchement
trouvé** (P-3).

- Ce qui est corrigé et prouvé [démontré] :
  - **M2R4-L-1** : `resolveTarget` retire le dossier `_rels/` sans la casse (drapeau `i`, `active-content.ts:41`). U3f
    inversé : objet OLE et contrôle ActiveX désignés depuis `word/_RELS/document.xml.rels`, objet OLE depuis
    `xl/worksheets/_RELS/…` et `ppt/slides/_RELS/…` : signalés. Contournements voisins cherchés, **aucun trouvé** :
    `_Rels/`, `_rELS/`, `_RELs/` (DOCX, XLSX, PPTX ; W1a), cibles `../word/…`, `../../../word/…` (au-delà de la racine),
    `/word/…`, `/WORD/OBJETS/O.BIN`, `./…`, `x/../…`, barre inverse, casse, fragment depuis `_RELS/` (W1b), dossier source
    en casse mixte `Word/_Rels/` (W1c), `control`, `activeXControlBinary`, `vbaProject` (DOCX, PPTX), `xlIntlMacrosheet`
    (XLSX) depuis `_RELS/` (W1d), nom `DOCUMENT.XML.RELS` (W1e). `_relſ/` (« ſ ») n'est pas une partie de relations,
    comme pour l'OPC (casse ASCII) : cohérent (W1e, information) ;
  - **M2R4-L-2 (b)** : `rawElementsExceed` avant l'analyse de `[Content_Types].xml` (`package.ts:153`) et des dessins
    (`xlsx.ts:117`). **Bombes de la revue précédente refusées en français, en moins d'une seconde, tas de 85 à 165 Mo** :
    PPTX de 86 Ko (types) **0,50 s** (mémoire épuisée en 98 s avant), XLSX de 79 Ko (types) **0,66 s** (95 s avant),
    XLSX de 79 Ko (dessin) **0,64 s** à l'inspection (73 s avant) et **0,41 s** à l'aperçu, DOCX de 79 Ko (types)
    **0,36 s** à la copie (85 s avant) et 0,62 s à l'inspection (déjà refusé). Contournements voisins, **tous refusés
    en français en moins d'une seconde** (0,36 à 0,95 s) :
    `[CONTENT_TYPES].XML` et `[content_types].xml` ajoutés au paquet (PPTX, XLSX, DOCX, copie), `[Content_Types].xml` en
    double, dessin `xl/Drawings/Drawing1.XML` (inspection et aperçu), dessin rangé hors de `xl/drawings/` ou sous un nom
    `.dat` déclaré XML, dessins de présentation `ppt/drawings/…` et `ppt/diagrams/…` (inspection et copie), dessin sans
    `{{` (W2a, W2b, W3a à W3d ; 14 bombes de 20 millions d'éléments). Un flux des types présent seulement sous une autre
    casse fait refuser le paquet (« parties [Content_Types].xml absentes », W2c) ;
  - **M2R4-L-3** : N20 isolé (`formats-robustesse-3.test.ts:290` attend `ligne 1, colonne 2000001` et
    `details.column`) : mutations N20 et V37 **détectées** ;
  - aucune régression des préalables précédents : X7 (`template_active_content`, `refused`), X8 et X9 (aucun constat
    bloquant, `add`) sur la fusion ; DOCX intégré à graphique ou à police incorporés : copie faite (témoin T8b/T8c, tête et
    fusion) ; 141 essais conformes (S11, ratio de temps, en échec une fois sous charge 14, conforme rejoué seul) ;
  - `npm run verify` **vert** sur la fusion à blanc (second passage ; le premier : un test de temps de N en délai
    dépassé sous charge 14 à 18, conforme rejoué seul) ; aucun fichier hors attribution ; migrations figées ; licences et
    matrice inchangées ; aucun motif quadratique nouveau.
- Ce qui empêche l'intégration :
  - **M2R5-L-1** [démontré] : la partie de relations **de la racine du paquet** (`_rels/.rels`) n'est plus reconnue comme
    partie de relations (`RELS_PART`, `active-content.ts:51`, et `isRelsPart`, `package.ts:125` : `[^/]+\.rels` exige un
    caractère avant `.rels`). Une ressource externe (`TargetMode="External"`) désignée depuis `_rels/.rels` est signalée
    par l'assemblage `a689ae5` (import d'un modèle DOCX sur confirmation, EC-31) et **ne l'est plus** avec L ; un objet
    OLE interne désigné depuis la racine n'est pas signalé non plus. Correctif : `[^/]*` aux deux endroits (essayé dans une
    copie jetable : les quatre cas signalés, 104 autres tests conformes).

## Constats — préalables

### Suivi des constats de la revue précédente

| Constat | État à `ada12cb` | Preuve (essais de la revue, tests de L, mutations) |
|---|---|---|
| M2R4-L-1 (cible depuis `_RELS/`) | **corrigé** | U3f inversé (4 cas) ; W1a à W1e ; mutations W1, W3, W4 détectées ; W2 non détectée (M2R5-L-5) |
| M2R4-L-2 (b) (types et dessins sans borne) | **corrigé** | 14 bombes (ci-dessus) ; W2a, W2b, W3a à W3d ; mutations W5 à W14 (voir tableau) |
| M2R4-L-2 (a, c, d, e) (EC-49) | hors préalables ; voir la section « EC-49 (a2e9ae3) » | — |
| M2R4-L-3 (N20) | **corrigé** | mutations N20 et V37 détectées |
| M2R3-L-1 à M2R3-L-7 | **inchangés, conformes** | 93 essais tels quels, 22 essais T, U1 à U4 ; X7, X8, X9 sur la fusion ; témoin T8b/T8c |

### M2R5-L-1 — [démontré ; hypothèse sur Word] À corriger : relations de la racine du paquet jamais lues (régression de l'assemblage)

- **Où.** `src/core/documents/active-content.ts:51` : `const RELS_PART = /(^|\/)_rels\/[^/]+\.rels$/i;` et
  `src/backend/modules/documents/package.ts:125` : `isRelsPart = (name) => /(^|\/)_rels\/[^/]+\.rels$/i.test(name)`.
  `[^/]+\.rels` exige au moins un caractère avant `.rels` : la partie de relations de la racine, **`_rels/.rels`** (nom
  imposé par l'OPC), n'est jamais une partie de relations. Elle est alors analysée comme une partie ordinaire
  (`scanOoxmlPart`), qui ne lit pas les relations. Introduit par M2R2-L-1 (relance 3 de la mission 2) ; l'assemblage
  reconnaît `/\.rels$/i` (`a689ae5:src/core/documents/active-content.ts:97`).
- **Preuves** (`gen/revue-m2r5-L-racine.log`, essai RACINE ; W1f) :
  - DOCX, relation `attachedTemplate` externe (`http://exemple.invalid/modele.dotm`) dans `_rels/.rels` : assemblage
    `a689ae5` : « Ressource externe chargée à l'ouverture (modèle attaché : …) » ; **tête `ada12cb` : `[]`** ; même
    résultat pour `_RELS/.rels` ;
  - témoin : la même relation dans `word/_rels/document.xml.rels` est signalée par les deux ;
  - objet OLE interne désigné depuis `_rels/.rels` ou `_RELS/.rels` (cible `word/objets/o.bin` ou `/word/objets/o.bin`) :
    non signalé (le repérage par relation, nouveau dans la mission, ne s'applique pas à la racine) ;
  - cause : `isRelsPart('_rels/.rels')` = `false`, `isRelsPart('word/_rels/document.xml.rels')` = `true` (W1f).
- **Conséquence** [lu] : un modèle DOCX dont la racine désigne une ressource externe demandait une confirmation explicite
  à l'import dans l'assemblage (`acceptActiveContent`, EC-31) et une extension qui l'apportait était refusée (constat
  bloquant `template_active_content`) ; après intégration de L, plus de confirmation ni de constat.
- **Hypothèse.** [hypothèse] Word n'utilise pas une relation externe de la racine autre que celles du paquet
  (propriétés, vignette, document principal) : la portée pratique serait faible. Word n'est pas disponible. La règle de
  l'EC-31 est de signaler toute ressource externe : c'est une perte de signalement par rapport au produit intégré.
- **Correction proposée** (essayée dans la copie de la tête, puis restaurée ; `gen/revue-m2r5-L-correctif-racine.log`) :
  `[^/]*\.rels` aux deux endroits. Résultat : ressource externe et objet OLE interne signalés depuis `_rels/.rels` et
  `_RELS/.rels` (W1f « DÉFAUT » passe en échec, comme attendu) ; `active-content.test.ts`, `documents.test.ts`,
  `formats-robustesse-4`, `-5`, essais U et W : 104 tests conformes. Ajouter un test (ressource externe et objet OLE
  depuis `_rels/.rels`, DOCX).

### M2R5-L-5 — [démontré] Mineur : mutations non détectées (préalables)

- W2 (seules `_rels` et `_RELS` reconnues, casse mixte oubliée) : **non détectée** ; les tests de L n'essaient que
  `_RELS/` (majuscules). Les essais W1a (`_Rels`, `_rELS`, `_RELs`) la détectent.
- W12 (borne des dessins placée avant le filtre `{{`) : non détectée, mais plus prudente (aucune action).
- **Correction proposée.** Un cas en casse mixte (`_Rels/`) dans le test M2R4-L-1 (W1a peut servir).

### Informations (aucune action demandée à L)

- **I-1 [démontré].** Sur `a2e9ae3`, les essais de la revue qui attendent le message « 3 000 000 éléments XML »
  (U4b, W2a, W2b, W3a à W3d : 7 essais) échouent **seulement par le message** : le refus vient désormais, plus tôt, du
  budget de nœuds (« 2 000 000 nœuds XML ») ; 137 autres conformes (`gen/revue-m2r5-L-essais-ec49.log`). Sur `a2e9ae3`,
  les bornes des types et des dessins (préalable M2R4-L-2 b) ne sont plus atteintes par les adaptateurs : défense en
  profondeur (dit par L), isolée seulement par l'appel direct de `ooxmlXmlParts` (mutations W10 à W14 sur `a2e9ae3` non
  rejouées).
- **I-2 [démontré].** Un flux des types d'une autre casse ajouté au paquet n'est pas lu comme flux des types
  (`entries.find(e.name === '[Content_Types].xml')`), mais comme une partie XML ordinaire, bornée (W2a). [hypothèse]
  Office refuserait un paquet à deux noms équivalents.
- **I-3 [lu].** Compte rendu de L (`6ff374c`) : « `npm run verify` exécuté sur `ada12cb` : 1 437 tests » ; mesuré sur la
  fusion : 1 438 réussis (4 ignorés) ; écart de 1 = test ajouté par la relance 6 de K (`a689ae5`).
- **I-4 [démontré].** LibreOffice 24.2 est installé sur cette machine (`/usr/bin/soffice`) : `formats-reels.test.ts` y
  tourne (41 modèles `.otp` et `.ots` réels ; 49 avec les `.ott` dans l'essai des marges). Word, Excel, PowerPoint : non
  disponibles.

## Verdict — EC-49 (`a2e9ae3`, section séparée)

**À corriger avant intégration** (EC-49 n'est pas un préalable ; les préalables se jugent sur `ada12cb`).

- Ce qui est fait et prouvé [démontré] :
  - **toutes les bombes de la revue précédente sont refusées en français, sans épuisement de la mémoire** (tas 5 à 6 Mo,
    0,25 à 3,2 s sous charge 16 à 23) : DOCX de 118 Ko (texte et commentaires) 3,2 s ; DOCX de 206 et 277 Ko
    (commentaires) 1,5 s ; DOCX de 147 Ko (instructions) 1,1 s ; DOCX de 74 Ko (10 millions d'attributs) 0,7 s ; DOCX de
    213 Ko à huit en-têtes 0,8 s (inspection) et 1,0 s (aperçu) ; DOCX de 28 Ko (2 999 000 éléments) 0,25 s (12,9 s et
    1 066 Mo avant) ; ODT `&#49;000` 0,63 s (13,9 s et 969 Mo avant) ; ODT de liste (100 et 150 éléments) : aperçu refusé
    en 0,12 et 0,14 s (21,3 et 38,1 s, 1 149 et 1 720 Mo avant) ; ODT `c = "1000"` 0,67 s ; DOCX et ODT de 20 millions
    d'éléments 1,2 et 1,3 s ; PPTX, XLSX (types, dessin), DOCX (copie) 0,2 à 1,4 s ;
  - UTF-16 compté (chaque `<`) : refusé (Y1d) ; décompte linéaire ; tests de L : 7 nouveaux (`formats-robustesse-6`) ;
  - **aucun faux refus sur les fichiers réels** : `formats-reels.test.ts` (41 modèles `.otp`, `.ots` de LibreOffice),
    bancs `formats-bench.test.ts`, `formats-classeurs`, `formats-presentations`, `formats-odf`, `formats-dotx` : 132
    tests conformes ; marges mesurées sur 49 modèles réels (plus grande partie : 14 322 nœuds, Grey_Elegant.otp).
- Ce qui empêche l'intégration :
  - **M2R5-L-2** [démontré] : **budget contourné** par une partie qui ne commence pas par `<` dans ses 64 premiers octets
    (`looksLikeXml`, `package.ts`) : l'analyseur accepte du texte avant la racine. DOCX de 118 Ko précédé de 64 fins de
    ligne (XML bien formé) ou d'un caractère : **mémoire épuisée** en 77 s et 67 s ; huit en-têtes précédés de 64 espaces
    (143 Ko) : **mémoire épuisée** en 139 s ; ODT de liste précédé de 64 fins de ligne : aperçu fait en 20,5 s, **1 148 Mo**
    (borne du rendu contournée) ;
  - **M2R5-L-3** [démontré] : **refus de modèles plausibles** acceptés par l'assemblage (DOCX, ODT) ou par `ada12cb` :
    l'estimation du rendu compte le **modèle entier** par ligne de liste. DOCX de 2,2 Mo de XML : aperçu refusé dès 460
    lignes (fait en 1,1 s sur `ada12cb`) ; XLSX de 2,5 Mo : refusé dès 398 lignes (2,8 s sur `ada12cb`) ; modèle réel de
    LibreOffice `Candy.otp` : refusé dès 1 496 lignes. Classeur modèle de 350 000 cellules (borne déclarée : 1 000 000) :
    refusé par le budget de nœuds (dit par L).
- Réserve écrite : **M2R5-L-4** [démontré] : valeurs répétées non bornées (préexistant) : DOCX de 40 Ko, un texte à
  2 000 000 d'emplacements `{{projet}}`, valeur de 200 caractères : **mémoire épuisée** à l'aperçu en 71 s (estimation :
  20 millions de caractères, sous la borne).
- `npm run verify` sur la fusion à blanc `a689ae5` + `6ff374c` (lancé pour information) : **vert** (1 445 tests, 4
  ignorés ; e2e 61, 1 ignoré ; `gen/revue-m2r5-L-verify-fusion-6ff374c.log`). Les tests de L sont conformes ; les
  défauts ci-dessus viennent des essais et des bombes de la revue.

## Constats — EC-49 (`a2e9ae3`)

### M2R5-L-2 — [démontré] À corriger : budget de nœuds et borne du rendu contournés (partie qui ne commence pas par `<`)

- **Où.** `src/backend/modules/documents/package.ts` (`a2e9ae3`) : `looksLikeXml(data)` rend vrai seulement si l'un des
  64 premiers octets est `<` après des octets « blancs » (`0`, tabulation, fins de ligne, espace, BOM) ; sinon la partie
  n'est **ni comptée** par `checkNodeBudget` **ni additionnée** par `checkRenderBudget`. Or `parseXml` (`xml.ts:51`)
  accepte du texte avant l'élément racine (nœud texte au premier niveau) : la partie est analysée ensuite par la lecture
  commune, le détecteur, les métadonnées. Soixante-quatre fins de ligne avant la racine donnent même un XML bien formé
  (sans déclaration).
- **Preuves** (tas plafonné à 2 048 Mo ; `gen/revue-m2r5-L-bombes-ec49-contournements.log` ; essais Y1a à Y1c) :
  - `docx-texte-blancs` : DOCX de 118 129 octets, `word/document.xml` précédé de 64 fins de ligne, 10 millions de
    `a<!---->` : **mémoire épuisée** (code 134) en 76,7 s ; `docx-texte-pref` (précédé de `a`) : **mémoire épuisée** en
    66,6 s ; même fichier sans préfixe : refusé en 3,2 s ;
  - `docx-multi-pref` : DOCX de 142 994 octets, huit en-têtes de 1 999 000 `<w:p/>` précédés de 64 espaces (le budget du
    fichier aurait refusé) : **mémoire épuisée** en 138,9 s ;
  - `odt-liste-pref` : ODT (ligne de liste de 19 millions d'espaces), `content.xml` précédé de 64 fins de ligne, 100
    éléments : aperçu **fait** en 20,5 s, tas **1 148 Mo** (refusé en 0,12 s sans préfixe) ;
  - dans Vitest : 2 000 001 commentaires précédés de 64 fins de ligne : accepté en 9,7 s (témoin sans préfixe : refusé en
    0,2 s) ; trois en-têtes de 1 500 000 nœuds précédés de 64 espaces : acceptés en 12,2 s, tas 1 190 Mo ;
    `checkRenderBudget` appelé directement : partie préfixée non comptée.
- **Portée.** Rétablit toutes les bombes (a), (c), (d) de M2R4-L-2 à 64 octets près ; les éléments restent bornés par
  `rawElementsExceed` (3 000 000). Mutations E8 (UTF-16 non compté) et E9 (seul le premier octet examiné) **non
  détectées** par les tests de L.
- **Correction proposée.** Compter toute partie que l'une des lectures peut analyser, sans heuristique sur les premiers
  octets : par exemple toute entrée dont le texte décodé (`decodeXmlPart`) contient `<`, ou toutes les entrées (les
  données binaires comptent quelques nœuds par `<` rencontré ; la taille décompressée est déjà bornée à 200 Mo) ; mêmes
  parties pour `checkRenderBudget` ; tests avec 64 blancs et un caractère avant la racine (DOCX, ODT, en-têtes multiples,
  liste ODT), UTF-16.

### M2R5-L-3 — [démontré] À corriger : refus de modèles plausibles (estimation du rendu grossière ; borne de cellules masquée)

- **Où.** `checkRenderBudget` (`package.ts`) : estimation = octets de toutes les parties XML du modèle × (1 + somme des
  lignes des listes), refus au-delà de 1 000 000 000. Le modèle entier est compté pour chaque ligne, alors que seule la
  ligne (ou le paragraphe) de liste est répétée. Dit par L (« Limites : la borne du rendu est une estimation »), sans les
  conséquences.
- **Preuves** (essais Y2a, Y2b et marges ; `gen/revue-m2r5-L-essais-y-ec49.log`, `-essais-y-tete.log`,
  `-reels-ec49.log`) :
  - DOCX de 2 172 756 octets de XML (texte fixe, une ligne de tableau à `{{l.x}}`) : aperçu **refusé** avec 500 lignes
    (« Rendu impossible … 500 ligne(s) de liste ») ; 400 lignes : fait. Sur `ada12cb` : 500 lignes faites en **1,1 s** ;
  - XLSX de 2 508 739 octets de XML (125 000 cellules stylées vides) : **refusé** dès 400 lignes ; 300 : fait. Sur
    `ada12cb` : 400 lignes faites en 2,8 s ;
  - modèles réels de LibreOffice : `Candy.otp` refusé à partir de 1 496 lignes, `Grey_Elegant.otp` de 1 617,
    `Growing_Liberty.otp` de 1 906 ; les `.ott` et `.ots` à partir de 22 705 à 78 752 lignes ;
  - classeur modèle de 350 000 cellules texte stylées (`s`, `t="s"`, `<v>` : environ 6 nœuds par cellule) : **refusé**
    par le budget d'une partie (2 000 000 de nœuds), alors que la borne déclarée par le contrat est de 1 000 000 de
    cellules ; accepté par `ada12cb` (15,2 s, tas 765 Mo). L l'a déclaré dans sa fiche (« environ 5 nœuds par cellule »),
    pas dans la matrice ni dans le texte de contrat proposé.
- **Portée.** Le DOCX et l'ODT sont des formats de l'assemblage : un modèle de 1 Mo de XML avec une liste de 1 000
  lignes (plausible pour un registre de tâches ou de risques) serait refusé là où l'assemblage le génère. [hypothèse] Les
  modèles Word usuels font de 50 à 300 Ko de XML (seuil de 3 300 à 20 000 lignes) ; non vérifié sur des fichiers Word.
- **Correction proposée.** Estimer le texte rendu par ce qui est répété : texte de la partie qui porte une liste ×
  lignes (ou texte de la ligne de liste × lignes) + texte du reste ; ou borner le texte réellement produit pendant le
  rendu (compteur commun aux adaptateurs, refus dès le dépassement). Aligner la borne de cellules déclarée (contrat,
  matrice) sur le budget de nœuds, ou exclure l'une de l'autre.

### M2R5-L-4 — [démontré] Réserve (préexistant) : valeurs répétées non bornées au rendu

- `docx-scalaire` : DOCX de 40 450 octets, un seul texte portant 2 000 000 de fois `{{projet}}` ; aperçu avec une valeur
  de 200 caractères : **mémoire épuisée** en 70,8 s (`a2e9ae3`) ; témoin `ada12cb` :
  `gen/revue-m2r5-L-bombes-scalaire-tete.log`. L'estimation de `checkRenderBudget` (20 millions de caractères) ignore la
  longueur des valeurs.
- [lu] L'aperçu du service emploie des valeurs d'exemple courtes (`‹libellé›`) ; la génération emploie les données du
  projet (descriptions de plusieurs centaines de caractères possibles).
- **Correction proposée.** La borne du texte réellement produit (M2R5-L-3) couvre aussi ce cas ; à défaut, compter
  emplacements × longueur maximale des valeurs.

### M2R5-L-6 — [démontré] Mineur : mutations non détectées (EC-49)

- Voir le tableau « Mutations » (préfixe E).
- Non détectées par les tests de L : E8 (UTF-16 non compté), E9 (seul le premier octet examiné), E12 (borne du rendu
  retirée du DOCX), E14 (du XLSX), E15 (du PPTX) : la borne du rendu n'est essayée que sur l'ODT. Les essais Y de la
  revue détectent E8, E9, E12 et E14 (`gen/revue-m2r5-L-mutations-essais.log`) ; E15 : aucun essai.
- **Correction proposée.** Un test par adaptateur pour la borne du rendu (DOCX, XLSX, PPTX) ; UTF-16 ; partie précédée de
  blancs (M2R5-L-2).

## Mutations

Références : copie `ada12cb`, 21 fichiers de tests (les 20 de la revue précédente et `formats-robustesse-5.test.ts`),
**407 tests réussis** ; copie `a2e9ae3`, 22 fichiers (`formats-robustesse-6.test.ts` en plus), **414 tests réussis**
(`gen/revue-m2r5-L-mutations-1.log`, `-2.log` ; charge 14 à 24). Deux copies en parallèle, option `--bail=1`, fichier
restauré après chaque mutation (copies vérifiées propres à la fin). Script : `gen/revue-m2r5-L-mutations.py`. Préfixe W :
`git diff 3bc7a4f ada12cb` (hors documents) ; N20, V37 : rejeu (M2R4-L-3) ; préfixe E : `git diff ada12cb a2e9ae3`.

| # | Mutation | Fichier | Résultat (tests de L) |
|---|---|---|---|
| W1 | M2R4-L-1 : drapeau `i` retiré (retour à `ee73e78`) | `active-content.ts` | détectée |
| W2 | M2R4-L-1 : seules `_rels` et `_RELS` reconnues (casse mixte oubliée) | `active-content.ts` | **non détectée** (essai W1a : détectée) |
| W3 | M2R4-L-1 : dossier de la source ignoré (cible résolue depuis la racine) | `active-content.ts` | détectée |
| W4 | M2R4-L-1 : nom de la partie de relations gardé dans la base | `active-content.ts` | détectée |
| W5 | M2R4-L-2 b : borne des types retirée | `package.ts` | détectée |
| W6 | M2R4-L-2 b : borne des types dans le `try` (refus avalé, types ignorés en silence) | `package.ts` | détectée |
| W7 | M2R4-L-2 b : borne des types après l'analyse | `package.ts` | détectée (35 s au lieu de moins de 5 s) |
| W8 | M2R4-L-2 b : borne des types dix fois plus haute | `package.ts` | détectée |
| W9 | M2R4-L-2 b : partie non nommée dans le refus des types | `package.ts` | détectée |
| W10 | M2R4-L-2 b : borne des dessins retirée | `xlsx.ts` | détectée |
| W11 | M2R4-L-2 b : dessin trop grand ignoré en silence | `xlsx.ts` | détectée |
| W12 | M2R4-L-2 b : borne des dessins avant le filtre `{{` (plus stricte) | `xlsx.ts` | **non détectée** (plus prudente ; essai W3d, information : détectée) |
| W13 | M2R4-L-2 b : borne des dessins dix fois plus haute | `xlsx.ts` | détectée |
| W14 | M2R4-L-2 b : borne des dessins après l'analyse | `xlsx.ts` | détectée |
| N20 | M2R4-L-3 (rejeu) : cellules répétées non comptées dans la ligne | `ods.ts` | détectée |
| V37 | M2R4-L-3 (rejeu) : colonne retirée du message de la borne ODS | `ods.ts` | détectée |
| E1 | EC-49 : budget de nœuds retiré de la lecture du paquet | `package.ts` | détectée |
| E2 | EC-49 : budget du fichier retiré (partie seule) | `package.ts` | détectée |
| E3 | EC-49 : attributs non comptés | `xml.ts` | détectée |
| E4 | EC-49 : textes non comptés | `xml.ts` | détectée |
| E5 | EC-49 : commentaires non comptés | `xml.ts` | détectée |
| E6 | EC-49 : instructions de traitement non comptées | `xml.ts` | détectée |
| E7 | EC-49 : sections CDATA non comptées | `xml.ts` | détectée |
| E8 | EC-49 : UTF-16 non compté (octet nul non sauté) | `package.ts` | **non détectée** (essai Y1d : détectée) |
| E9 | EC-49 : partie comptée seulement si `<` est le premier octet | `package.ts` | **non détectée** (essai Y1d : détectée) |
| E10 | EC-49 : budget du fichier dix fois plus haut | `package.ts` | détectée |
| E11 | EC-49 : budget d'une partie porté à 3 000 000 | `package.ts` | détectée |
| E12 | EC-49 : texte rendu non borné (DOCX) | `docx.ts` | **non détectée** (essai Y2b : détectée) |
| E13 | EC-49 : texte rendu non borné (ODF) | `odt.ts` | détectée |
| E14 | EC-49 : texte rendu non borné (XLSX) | `xlsx.ts` | **non détectée** (essai Y2b : détectée) |
| E15 | EC-49 : texte rendu non borné (PPTX) | `pptx.ts` | **non détectée** (aucun essai) |
| E16 | EC-49 : lignes de liste non comptées dans l'estimation | `package.ts` | détectée |
| E17 | EC-49 : espaces ODF non comptés dans l'estimation | `package.ts` | détectée |
| E18 | EC-49 : estimation des espaces : valeur non numérique comptée 1 | `odf.ts` | détectée |
| E19 | EC-49 : estimation des espaces : fin de valeur non contrôlée | `odf.ts` | détectée |
| E20 | EC-49 : borne du texte rendu dix fois plus haute | `package.ts` | détectée |

Bilan : **36 mutations exécutées**. Préalables (W, N20, V37) : **16, dont 14 détectées** ; non détectées : W2 (manque de
test : casse mixte, M2R5-L-5) et W12 (plus prudente). EC-49 (E) : **20, dont 15 détectées** ; non détectées : E8, E9
(M2R5-L-2), E12, E14, E15 (borne du rendu essayée seulement sur l'ODT, M2R5-L-6). Rejouées contre les essais de la
revue : W2, W12, E8, E9, E12, E14 détectées ; E15 non (`gen/revue-m2r5-L-mutations-essais.log`).

## Chevauchements

- `node scripts/controle/check-overlaps.mjs --chantier L`, depuis une copie de l'assemblage `a689ae5` puis depuis la
  fusion à blanc : 0 bloquant nouveau, 0 connu, 0 à examiner, 0 information ; L : `6ff374c`, 37 commits non intégrés
  (la branche entière, préalables et suite d'EC-49 compris) ; **« aucun chevauchement trouvé »**, sortie 0
  (`gen/revue-m2r5-L-overlaps-chantier-L-assemb.log`, `-fusion.log`).
- `--statique` sur l'assemblage et sur la fusion : « aucun chevauchement trouvé », sortie 0 (5 informations
  `FICHIER_PARTAGE` connues, sans rapport avec L) ; aussi dans les deux `npm run verify`.
- Fichiers : `git diff 3bc7a4f ada12cb` (5 fichiers), `git diff ada12cb 6ff374c` (14 fichiers) et toute la mission
  (`git diff a689ae5...6ff374c`) sont dans « Fichiers attribués » de la fiche de L (`src/core/documents/**`,
  `src/core/formats/**`, `src/core/spreadsheets/**`, `src/core/presentations/**`, `src/backend/modules/documents/**`,
  `src/core/contracts/api/documents.ts`, `src/renderer/features/documents/**`, tests `formats*`, `active-content`,
  `tests/fixtures/formats/**`, `docs/formats/**`, fiche). Aucun fichier de la coordination (`src/core/imports/**`,
  `src/backend/util/**`, `docs/coordination/**`, `docs/STATUS.md`, `docs/CONTRACTS.md`, `docs/conception/**`,
  `docs/chantiers/controle/**`, `scripts/**`, `package*.json`), de K, M ni N ; **aucune migration**.
- Réutilisations imposées [lu] : un seul analyseur XML (`xml.ts` : `rawNodeCount` ajouté à `a2e9ae3`, additif ;
  `parseXml` inchangé ; utilisateurs `src/core/imports/xlsx.ts` et `src/core/connectors/xlsx-sheet.ts` non touchés, leurs
  tests verts dans les fusions) ; un seul détecteur ; un seul ZIP.
- Tête finale de l'assemblage `352df9e` : aucun fichier commun avec L ; `merge-tree` sans conflit (`ada12cb`,
  `6ff374c`) ; `--chantier L` et `--statique` depuis une copie de `352df9e` : « aucun chevauchement trouvé », sortie 0.
- **Verdict (P-3) : aucun chevauchement trouvé.**

## Commandes et résultats

| Commande (copie temporaire) | Résultat |
|---|---|
| Fusion à blanc : copie de `a689ae5`, `git merge --no-edit ada12cb` (commit local `fcc4a6d`), `npm run verify`, premier passage (charge 10 à 15) | sortie 1 : **un** échec, `tests/integration/extensions-code.test.ts` (N) « limite d'appels par exécution … » : délai de 20 s dépassé sous charge 14 à 18 ; rejoué seul : 37 réussis ; `gen/revue-m2r5-L-verify-fusion-1.log`, `-verify-fusion-rejeu-extensions-code.log` |
| Même fusion, `npm run verify`, second passage (charge 12 à 15) | **sortie 0** ; typage vert ; frontières « conformes » ; « aucun chevauchement trouvé » ; **121 fichiers (120 réussis, 1 ignoré), 1 438 tests réussis, 4 ignorés** ; **e2e : 61 réussis, 1 ignoré** (6,9 min) ; total 12 min 24 s ; `gen/revue-m2r5-L-verify-fusion.log` |
| Nettoyage après chaque passage e2e : `find /tmp -maxdepth 1 \( -name 'pos-e2e-*' -o -name 'pos-host-*' -o -name 'playwright-artifacts-*' \) -mmin +20 -exec rm -rf {} +` | aucun reste de plus de 20 min (un dossier récent d'une autre revue laissé) ; en fin de revue : copies `rv-l-m2r5-*` retirées (`git worktree remove`), fichiers de bombes supprimés, 9 dossiers `/tmp/formats-*` laissés par les mutations interrompues (`--bail`) supprimés |
| Essais de la revue précédente tels quels, tête `ada12cb` (8 fichiers, 131 essais) | **2 échecs** : U3f (« DÉFAUT » : contrôle croisé, M2R4-L-1 corrigé) et S11 (ratio de temps, charge 14 ; **rejoué seul : conforme**) ; 129 réussis ; `gen/revue-m2r5-L-essais-origine.log`, `-essais-s11-rejeu.log` |
| Partie U (U3f inversé) et partie W (nouveaux), tête `ada12cb` | **28 réussis** (15 + 13 ; W1f « DÉFAUT » constate M2R5-L-1) ; `gen/revue-m2r5-L-essais-uw.log` |
| Essais d'extension X1 à X9, `extensions-formats.test.ts` (N), témoin T8b/T8c, fusion `fcc4a6d` | **17 réussis** ; X7 : `template_active_content`, `refused` ; X8 : aucun constat, `add` ; X9 : aucun constat bloquant, `add` ; T8b/T8c : copie faite ; `gen/revue-m2r5-L-fusion-extensions.log` |
| Essai RACINE, assemblage `a689ae5` seul puis tête `ada12cb` | assemblage : ressource externe de `_rels/.rels` et `_RELS/.rels` **signalée** ; tête : **`[]`** ; `gen/revue-m2r5-L-racine.log` |
| Correctif de M2R5-L-1 essayé dans la copie de la tête (`[^/]*`, deux lignes, restauré) | W1f « DÉFAUT » en échec (défaut corrigé) ; RACINE : les quatre cas signalés ; 104 autres tests conformes ; `gen/revue-m2r5-L-correctif-racine.log` |
| Bombes des préalables (esbuild, génération puis mesure en processus séparé, tas 2 048 Mo, délai 300 s), 14 cas, tête `ada12cb` | **14 refus français, 0,36 à 0,95 s**, tas 85 à 165 Mo ; `gen/revue-m2r5-L-bombes-prealables.log` ; fichiers supprimés après chaque cas |
| Bombes de la revue précédente, 20 cas, `a2e9ae3` | **19 refus français sans épuisement de la mémoire** (0,25 à 3,2 s, tas 5 à 6 Mo) ; `docx-comm-u16 20000000` : refusé comme archive trop volumineuse (sans objet) ; `gen/revue-m2r5-L-bombes-ec49.log` |
| Bombes de contournement, 5 cas, `a2e9ae3` ; témoin `docx-scalaire` sur `ada12cb` | **mémoire épuisée** : `docx-texte-blancs` (76,7 s), `docx-texte-pref` (66,6 s), `docx-multi-pref` (138,9 s), `docx-scalaire` (70,8 s ; `ada12cb` : 84,7 s) ; `odt-liste-pref` : aperçu fait, 20,5 s, 1 148 Mo ; `gen/revue-m2r5-L-bombes-ec49-contournements.log`, `-bombes-scalaire-tete.log` |
| Partie Y, `a2e9ae3` ; témoin `ada12cb` | `a2e9ae3` : 6 réussis (après correction des seuils XLSX de Y2b, calculés trop bas au premier passage) ; `ada12cb` : 6 réussis, tout accepté (Y2a : 15,2 s, 765 Mo) ; `gen/revue-m2r5-L-essais-y-ec49.log`, `-essais-y-tete.log` |
| Essais de la revue (144) sur `a2e9ae3`, pour information | 137 réussis ; 7 échecs par le seul message (I-1) ; `gen/revue-m2r5-L-essais-ec49.log` |
| Fichiers réels et bancs sur `a2e9ae3` : `formats-reels`, `formats-bench`, `formats-classeurs`, `formats-presentations`, `formats-odf`, `formats-dotx`, marges | **132 réussis** ; marges des 49 modèles réels (M2R5-L-3) ; `gen/revue-m2r5-L-reels-ec49.log` |
| Balayage des expressions rationnelles (`gen/revue-m2r4-L-regex.cjs`) | `ada12cb` : 128 littéraux ; `a2e9ae3` : 129 (`/[&#]/` en plus) ; aucun `new RegExp` ; seuls suspects : les deux déjà examinés (`sources.ts:446`, `odt.ts:97`) ; `gen/revue-m2r5-L-regex.log` |
| Mutations (36) et rejeu des non détectées contre les essais | voir « Mutations » |
| `node scripts/controle/check-overlaps.mjs --chantier L` et `--statique` (assemblage, fusion) | sortie 0 ; « aucun chevauchement trouvé » |
| `npm run formats:matrice` (fusion `fcc4a6d`) | sortie 0 ; 10 tests réussis ; MD5 de `docs/formats/MATRICE.md` `58d9b7df4990007c62acb4d0cd0546cb` avant, après et sur `ada12cb` ; `gen/revue-m2r5-L-matrice.log` |
| `npm run licenses` (fusion) | sortie 0 ; `package.json` et `package-lock.json` identiques à l'assemblage ; `gen/revue-m2r5-L-licenses.log` |
| `npx vitest run tests/unit/migrations-frozen.test.ts` (fusion) | 24 réussis, 1 ignoré ; aucune migration ajoutée ni modifiée ; `gen/revue-m2r5-L-migrations.log` |
| Fusion à blanc : copie de `a689ae5`, `git merge --no-edit 6ff374c` (commit local `13ecf22`, sans conflit), `npm run verify` (pour information ; charge 14 à 17 au début, 8,6 à la fin) | **sortie 0** ; frontières « conformes » ; « aucun chevauchement trouvé » ; **122 fichiers (121 réussis, 1 ignoré), 1 445 tests réussis, 4 ignorés** ; **e2e : 61 réussis, 1 ignoré** (5,2 min) ; total 9 min 13 s ; `gen/revue-m2r5-L-verify-fusion-6ff374c.log` ; compte rendu de L (1 444 tests sur `a2e9ae3`) : écart de 1 = relance 6 de K |

## Non vérifié

- **Ouverture réelle dans Word, Excel, PowerPoint** (non installés) : usage par Word d'une relation externe de la racine
  du paquet (M2R5-L-1) ; paquet à deux flux des types d'une casse différente (I-2). LibreOffice 24.2 est installé (I-4) :
  seuls ses modèles livrés ont servi (marges, `formats-reels.test.ts`) ; aucune ouverture par LibreOffice des fichiers
  fabriqués de la revue.
- Plafond mémoire du processus principal d'Electron : non mesuré (Node, tas de 2 048 Mo).
- Décompte des nœuds en UTF-16 face à des guillemets fabriqués dans une balise (octet `0x22` d'un caractère non ASCII) :
  non essayé (les `<` sont tous comptés ; seuls les attributs pourraient être sous-comptés).
- `npm run verify` sur la tête de L seule et sous Windows : non relancés.
- Tailles réelles des modèles Word d'un utilisateur (seuil de M2R5-L-3) : [hypothèse] 50 à 300 Ko de XML ; non mesuré.

## Demandes au coordinateur

1. **Préalables (`ada12cb`) : ne pas intégrer en l'état ; relance très courte de L pour M2R5-L-1** (`[^/]*\.rels` à
   `active-content.ts:51` et `package.ts:125`, test : ressource externe et objet OLE désignés depuis `_rels/.rels`, DOCX).
   Recommandé dans le même commit : un cas `_Rels/` (casse mixte) au test M2R4-L-1 (M2R5-L-5). Tout le reste des
   préalables est prouvé ; la revue suivante peut se limiter au correctif, au rejeu de W1f, RACINE, W1a et à la fusion.
   Si la coordination préfère intégrer `ada12cb` sans attendre (portée pratique [hypothèse] faible), l'écrire comme
   réserve à EC-31 et dans l'entrée `UC23.contenu-actif` (texte au point 5, variante A, « si M2R5-L-1 n'est pas corrigé »).
2. **Suite d'EC-49 (`a2e9ae3`, `6ff374c`) : ne pas l'intégrer en l'état** (M2R5-L-2 : contournement par 64 octets ;
   M2R5-L-3 : refus de modèles plausibles). Corrections proposées dans les constats ; les tests de L couvrent bien les
   bombes d'origine (15 mutations sur 20 détectées). Si la coordination intègre malgré tout `6ff374c` comme amélioration
   partielle (toutes les bombes d'origine refusées en quelques secondes), utiliser la variante B du point 5, qui écrit les
   restes.
3. **EC-49 reste ouvert, « en partie »** (textes au point 5). Responsable L (`TECH.xml`). Pas un préalable.
4. **Prévenir N (P-9)** : aucune modification de N requise ; avec M2R5-L-1 corrigé, une extension qui apporte un DOCX
   dont la racine désigne une ressource externe redevient un constat bloquant, comme dans l'assemblage (X-type de
   `extensions-formats.test.ts` à ajouter par N s'il le juge utile).
5. **Textes de report L-6** (à appliquer à l'intégration ; ils remplacent ceux de la revue M2R4-L, point 5 ; `<commit>` :
   commit intégré ; **variante A** : intégration des préalables (`ada12cb`, ou le commit qui corrige M2R5-L-1) ;
   **variante B** : intégration de `6ff374c` ; passages propres à une variante signalés par « A : » et « B : ») :
   - (1) `docs/conception/FORMATS.md` §3.2 (identique pour A et B), remplacer les lignes `.xlsx` (ligne 70),
     `.xlsm, .xltx, .xltm` (ligne 71) et `.ods, .ots` (ligne 74) par :
     - « | `.xlsx` | Microsoft, LibreOffice | **couvert F2** (données d'une feuille : import d'un projet, connecteur) ;
       **couvert F3** (modèle, module Documents) | **couvert F1** (aperçu tabulaire de l'import ; texte des cellules
       d'un modèle) [F3] | **couvert F3** (modèle : emplacements dans les cellules, valeurs toujours écrites en texte)
       | **couvert F2** pour une feuille de connecteur (fidélité déclarée par le chantier M ; seules les cellules
       synchronisées changent, autres feuilles, styles et formules repris) ; **couvert F3** (copie d'un modèle,
       métadonnées identifiantes retirées au choix) ; export d'une vue à faire | `tests/integration/imports.test.ts`,
       `tests/e2e/imports.spec.ts`, `tests/integration/connectors.test.ts`, `tests/unit/xlsx-sheet.test.ts`,
       `tests/e2e/connectors.spec.ts`, `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-bench.test.ts`,
       `tests/unit/formats-robustesse.test.ts`, `tests/unit/formats-robustesse-2.test.ts`,
       `tests/unit/formats-robustesse-3.test.ts`, `tests/unit/formats-robustesse-4.test.ts`,
       `tests/unit/formats-robustesse-5.test.ts`, `tests/integration/formats-robustesse.test.ts` | »
     - « | `.xltx` (modèle) | Microsoft | **couvert F3** (modèle) | **couvert F1** [F3] | **couvert F3** (produit un
       `.xlsx`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-classeurs.test.ts`,
       `tests/unit/formats-bench.test.ts` | »
     - « | `.xlsm`, `.xltm` | Microsoft | à faire [F2 ; macros jamais exécutées] | à faire | à faire | à faire | — | »
     - « | `.ods`, `.ots` (ODF) | LibreOffice (et Microsoft) | **couvert F3** (modèle) | **couvert F1** [F2] |
       **couvert F3** (`.ots` produit un `.ods`) | **couvert F3** (copie d'un modèle) |
       `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-bench.test.ts`,
       `tests/unit/formats-robustesse.test.ts`, `tests/unit/formats-robustesse-2.test.ts`,
       `tests/unit/formats-robustesse-3.test.ts` | »
   - (1 suite) §3.3 (identique pour A et B), remplacer `.pptx, .potx, .ppsx` (ligne 82) et `.odp, .otp, .fodp`
     (ligne 85) par :
     - « | `.pptx`, `.potx`, `.ppsx` | Microsoft, LibreOffice | **couvert F3** (modèle) | **couvert F1** (texte des
       diapositives) [F3] | **couvert F3** (`.potx` et `.ppsx` produisent un `.pptx`) | **couvert F3** (copie d'un
       modèle) | `tests/integration/formats-presentations.test.ts`, `tests/unit/formats-bench.test.ts`,
       `tests/unit/formats-robustesse.test.ts`, `tests/unit/formats-robustesse-2.test.ts`,
       `tests/unit/formats-robustesse-3.test.ts`, `tests/unit/formats-robustesse-4.test.ts`,
       `tests/unit/formats-robustesse-5.test.ts`, `tests/integration/formats-robustesse.test.ts` ; divergences non
       relues (dit) | »
     - « | `.odp`, `.otp` | LibreOffice | **couvert F3** (modèle) | **couvert F1** [F3] | **couvert F3** (`.otp`
       produit un `.odp`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-presentations.test.ts`,
       `tests/unit/formats-bench.test.ts`, `tests/unit/formats-robustesse-3.test.ts`, `tests/unit/formats-reels.test.ts`
       (modèles `.otp` réels de LibreOffice, quand il est installé) | »
     - « | `.fodp` (ODF à plat) | LibreOffice | à faire [F2] | à faire [F3] | à faire [F3] | à faire [F3] | — | »
     - Aucune extension ajoutée ni retirée : deux lignes scindées (`.xltx`, `.fodp`). Lignes `.docx`, `.dotx`, `.odt`,
       `.ott` : inchangées (leurs limites nouvelles sont dans la matrice, qui fait foi). *Modifié par rapport à M2R4-L :
       preuve `formats-robustesse-5.test.ts` (`.xlsx`, `.pptx`), `formats-reels.test.ts` (`.odp`, `.otp`).*
   - (1 suite) `docs/STATUS.md`, UC-23 à UC-28, ajouter : « chantier L, mission 2 (intégrée le <date>, `<commit>`) :
     classeurs (`.xlsx`, `.xltx`, `.ods`, `.ots`) et présentations (`.pptx`, `.potx`, `.ppsx`, `.odp`, `.otp`) comme
     modèles, couverts (matrice `docs/formats/MATRICE.md`, qui fait foi) ; contenu actif des classeurs et des
     présentations détecté (parties XML au sens de la RFC 7303 ou lues par L, quel que soit leur nom ; noms comparés en
     casse ASCII ; parties binaires et images jamais lues comme XML) ; macros, objets incorporés, contrôles ActiveX et
     feuilles de macros repérés aussi par le type de relation et le type déclaré, parties de relations `_rels/` de toute
     casse et relations de la racine du paquet comprises, **DOCX compris** (EC-31) ; lecture bornée : classeurs dès
     l'inspection (cellules, caractères), texte ODF par partie (ODT compris), 256 niveaux par partie pour tout format,
     **A :** 3 000 000 d'éléments XML par partie, `[Content_Types].xml` et dessins des classeurs compris (EC-49 en
     partie : autres nœuds, total du fichier et aperçu rendu non bornés) ; **B :** dès la lecture du paquet, 2 000 000 de
     nœuds XML par partie et 4 000 000 par fichier (éléments, attributs, textes, commentaires ; environ 5 nœuds par
     cellule d'un classeur), 3 000 000 d'éléments par partie en défense ; aperçu et génération refusés quand le texte
     estimé (texte du modèle × (lignes de liste + 1)) dépasse 1 000 000 000 de caractères (EC-49 en partie : parties qui
     ne commencent pas par `<` non comptées, estimation qui peut refuser un grand modèle à longue liste, valeurs répétées
     non bornées) ; **(fin des variantes)** métadonnées des paquets OOXML (DOCX compris) lues selon le type déclaré ;
     divergences des présentations PowerPoint non relues (dit) ; ouverture réelle dans Excel, Calc, PowerPoint, Impress :
     recette ». *Modifié : `_rels/` de toute casse et racine du paquet (M2R4-L-1, M2R5-L-1) ; bornes selon la variante.*
     Si M2R5-L-1 n'est pas corrigé à l'intégration, remplacer « et relations de la racine du paquet comprises » par
     « (sauf les relations de la racine du paquet, `_rels/.rels` : revue M2R5-L-1) ».
   - (2) `docs/CONTRACTS.md` : « 2026-09-28 | Module `documents` (L, mission 2) | `TEMPLATE_FORMATS` =
     `['docx','odt','ods','odp','xlsx','pptx']` : un modèle ou un document peut avoir ces formats ;
     `documents.divergences` rend `unavailable` (texte) pour un document `.pptx` (pas de relecture des valeurs) ; lecture
     bornée, refus `VALIDATION` en français : classeur XLSX (inspection, aperçu, génération, relecture) au-delà de
     1 000 000 de cellules (classeur entier), de 20 000 000 de caractères ou de 32 767 caractères dans une cellule ;
     classeur ODS (inspection et aperçu ; la génération ne développe pas les répétitions) au-delà de 2 000 000 de
     cellules (répétitions comprises), de 20 000 000 de caractères ou de 32 767 caractères dans une cellule ; toute
     partie de texte ODF (`.odt`, `.ott`, `.ods`, `.ots`, `.odp`, `.otp` ; inspection, aperçu, génération, relecture)
     au-delà de 20 000 000 de caractères, espaces `text:s` compris (1 000 au plus par élément) ; tout format : partie
     imbriquée sur plus de 256 niveaux ; **A :** partie de plus de 3 000 000 d'éléments XML (`details.part`),
     `[Content_Types].xml` et dessins des classeurs compris ; **B :** dès la lecture du paquet (toute méthode qui lit un
     modèle ou un document), partie de plus de 2 000 000 de nœuds XML (`details.part`, `details.maxNodes`) ou fichier de
     plus de 4 000 000 au total (un classeur XLSX compte environ 5 nœuds par cellule : la borne d'une feuille, vers
     400 000 cellules, passe avant celle de 1 000 000 de cellules) ; `documents.previewTemplate` et `documents.generate` :
     refus « Rendu impossible » quand le texte du modèle × (lignes de liste + 1) dépasse 1 000 000 000 de caractères
     (`details.templateChars`, `details.listRows`, `details.maxChars`) ; **(fin des variantes)** génération ODS refusée
     quand la liste dépasserait la ligne 1 048 576 ; `documents.inspectFile` d'un paquet OOXML (DOCX compris) :
     `identifying` et `unreadable` portent sur les parties XML au sens du type déclaré (RFC 7303 : `application/xml`,
     `text/xml`, `…+xml` ; noms en casse ASCII), plus seulement sur les noms `*.xml` ; `activeContent` signale aussi une
     macro, un objet incorporé, un contrôle ActiveX ou une feuille de macros désignés par leur relation (partie de
     relations `_rels/` de toute casse, racine du paquet comprise) ou leur type déclaré, quel que soit leur chemin ;
     remarque sur les noms `_pos.` réservés ; `templateExtensions()` rend 13 suffixes (`.docx, .dotx, .odt, .ott, .ods,
     .ots, .xlsx, .xltx, .odp, .otp, .pptx, .potx, .ppsx`) | additif, sauf les bornes (plus strictes : profondeur et
     **A :** nombre d'éléments **B :** nombre de nœuds et texte rendu **(fin)** pour tous les formats, texte ODF pour l'ODT
     déjà intégré), la sélection des parties de métadonnées des DOCX et le contenu actif des DOCX (un objet, un contrôle
     ou des macros rangés hors des dossiers usuels demandent désormais la confirmation) ; un appelant qui compare la liste
     des suffixes à une liste fixe doit être revu (extensions, N : fait en mission 2) ». *Modifié : `[Content_Types].xml`
     et dessins (A) ; nœuds et rendu (B) ; `_rels/` de toute casse et racine (M2R4-L-1, M2R5-L-1).*
   - (3) Registre, **mettre à jour les lignes existantes, sans en créer** (P-1) :
     - `UC23.formats-classeurs-modeles` : état « intégré » + commit d'intégration ; fichiers
       `src/core/spreadsheets/{ods,xlsx-template}.ts`, `src/backend/modules/documents/xlsx.ts`, adaptateur `ods` dans
       `src/backend/modules/documents/odt.ts` (et non `{ods,xlsx}.ts`) ; réutilise `src/core/imports/xlsx.ts` (lecture,
       `maxCells`) et `src/core/connectors/xlsx-sheet.ts` (écriture) ; preuves
       `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-robustesse.test.ts`,
       `tests/unit/formats-robustesse-2.test.ts`, `tests/unit/formats-robustesse-3.test.ts`,
       `tests/unit/formats-robustesse-4.test.ts`, `tests/unit/formats-robustesse-5.test.ts`,
       `tests/integration/formats-robustesse.test.ts` (B : et `tests/unit/formats-robustesse-6.test.ts`). *Modifié :
       `formats-robustesse-5` (et `-6` en B).*
     - `UC23.formats-presentations` : même mise à jour ; fichiers `src/core/presentations/drawingml.ts`,
       `src/backend/modules/documents/pptx.ts`, adaptateur `odp` dans `odt.ts` (et non `{pptx,odp}.ts`) ; preuves
       `tests/integration/formats-presentations.test.ts`, `tests/unit/formats-robustesse.test.ts`,
       `tests/unit/formats-robustesse-2.test.ts`, `tests/unit/formats-robustesse-3.test.ts`,
       `tests/unit/formats-robustesse-4.test.ts`, `tests/unit/formats-robustesse-5.test.ts`,
       `tests/integration/formats-robustesse.test.ts`, `tests/unit/formats-reels.test.ts`. *Modifié :
       `formats-robustesse-5`, `formats-reels`.*
     - `UC23.contenu-actif` : ajouter « étendu aux classeurs et présentations (toute partie XML au sens de la RFC 7303
       ou lue par L, quel que soit son nom ; noms en casse ASCII ; parties binaires et images jamais lues comme XML ;
       actions `ppaction://` hors navigation ; contrôles ; tableur ODF) ; macros, objets incorporés, contrôles ActiveX
       et feuilles de macros repérés aussi par le type de relation (parties de relations `_rels/` de toute casse, racine
       du paquet comprise) et le type déclaré, quel que soit le chemin, DOCX compris (EC-31), mission 2 de L, `<commit>` ;
       preuves `tests/unit/formats-robustesse-4.test.ts`, `tests/unit/formats-robustesse-5.test.ts` ». Si M2R5-L-1 n'est
       pas corrigé : remplacer « racine du paquet comprise » par « sauf la racine du paquet (`_rels/.rels`, revue
       M2R5-L-1 : une ressource externe désignée depuis la racine n'est plus signalée, contrairement à l'assemblage) ».
       *Modifié : `_rels/` de toute casse, racine, `formats-robustesse-5`.*
     - `UC23.formats-suites` et `UC40.fournisseurs-documents` : ajouter FMT-2 (partie modèles) et FMT-3, et le champ
       `readsBack` de `DocumentFormatAdapter`. *Inchangé.*
     - `TECH.xml` : remplacer « **EC-49 (à faire, L)** : borne de nœuds par partie et borne de l'aperçu rendu (revue
       M2R3-L-4) » par :
       - **A :** « EC-49 **en partie** (mission 2 de L, `<commit>`) : `rawElementsExceed`, 3 000 000 d'éléments par
         partie, compté sur le texte brut avant l'analyse, `[Content_Types].xml` et dessins compris (ajout additif à
         `xml.ts`, `parseXml` inchangé ; tests `formats-robustesse-4.test.ts`, `formats-robustesse-5.test.ts`) ; reste à
         faire (L) : autres nœuds et attributs, total du fichier, borne plus basse, estimation des espaces par référence
         de caractère, aperçu rendu (revues M2R4-L-2, M2R5-L) » ;
       - **B :** « EC-49 **en partie** (mission 2 de L, `<commit>`) : `rawElementsExceed` (3 000 000 d'éléments par
         partie) et `rawNodeCount` (nœuds comptés sur les octets), ajouts additifs à `xml.ts`, `parseXml` inchangé ;
         budget de nœuds à la lecture du paquet (2 000 000 par partie, 4 000 000 par fichier) et estimation du texte
         rendu (1 000 000 000 de caractères), `package.ts` ; tests `formats-robustesse-4.test.ts`,
         `formats-robustesse-5.test.ts`, `formats-robustesse-6.test.ts` ; reste à faire (L) : parties qui ne commencent
         pas par `<` dans leurs 64 premiers octets non comptées (M2R5-L-2), estimation du rendu grossière (M2R5-L-3),
         valeurs répétées (M2R5-L-4) (revue `revues/2026-09-28-moment-C-mission2r5-L.md`) ».
   - (4) `docs/coordination/ECARTS.md`, EC-49 : garder « ouvert » ; remplacer « **en cours (L, relance 4 de la mission 2,
     non intégrée)** : … aperçu rendu non borné » par :
     - **A :** « **En partie** (mission 2 de L, `<commit>`) : borne de 3 000 000 d'éléments XML par partie avant
       l'analyse (lecture commune, parties illisibles, détecteur, métadonnées, classeurs, `[Content_Types].xml`, dessins) ;
       bombes de M2R3-L-4 et de M2R4-L-2 (b) (PPTX de 86 Ko, XLSX de 79 Ko) refusées en français en moins d'une seconde.
       Reste (revues `revues/2026-09-28-moment-C-mission2r4-L.md`, M2R4-L-2 a, c, d, e, et
       `revues/2026-09-28-moment-C-mission2r5-L.md`) : nœuds non éléments et attributs (DOCX de 118 Ko : mémoire
       épuisée) ; total du fichier (huit parties sous la borne : mémoire épuisée) ; borne plus basse (une partie de
       2 999 000 éléments : 1 066 Mo) ; estimation des espaces par référence de caractère (13,9 s) ; aperçu rendu (2,85
       milliards de caractères ; valeurs répétées : DOCX de 40 Ko, mémoire épuisée). Suite proposée par L (`a2e9ae3`,
       non intégrée) : à corriger (M2R5-L-2, M2R5-L-3) » ;
     - **B :** « **En partie** (mission 2 de L, `<commit>`) : budget de 2 000 000 de nœuds XML par partie et de
       4 000 000 par fichier, compté à la lecture du paquet (éléments, attributs, textes, commentaires, instructions) ;
       3 000 000 d'éléments par partie en défense ; estimation prudente des espaces ; estimation du texte rendu (1 000 000 000
       de caractères) ; toutes les bombes de M2R3-L-4 et M2R4-L-2 refusées en français en 0,25 à 3,2 s (tas 5 Mo). Reste
       (revue `revues/2026-09-28-moment-C-mission2r5-L.md`) : partie qui ne commence pas par `<` dans ses 64 premiers
       octets non comptée (M2R5-L-2 : DOCX de 118 Ko précédé de 64 fins de ligne, mémoire épuisée) ; estimation qui
       compte le modèle entier par ligne de liste (M2R5-L-3 : DOCX de 2,2 Mo refusé dès 460 lignes, modèle réel
       `Candy.otp` dès 1 496) ; valeurs répétées non bornées (M2R5-L-4 : DOCX de 40 Ko, mémoire épuisée) ».
   - (5) N : rien à livrer. *Inchangé.*
6. **Recette.** Word lèverait l'hypothèse de M2R5-L-1 (relation externe de la racine) ; LibreOffice, installé, peut
   servir à produire des modèles réels plus grands (DOCX, XLSX) pour régler l'estimation du rendu (M2R5-L-3).

---

Faits vérifiés : [démontré] (exécution), [lu] (lecture du code). Hypothèses : [hypothèse] ; extrapolations :
[extrapolation]. Propositions : « Correction proposée », « Proposition ». Journaux et essais :
`scratchpad/gen/revue-m2r5-L-*`, `scratchpad/gen/essais-2026-09-28-mission2r5-L.test.ts.txt`.
