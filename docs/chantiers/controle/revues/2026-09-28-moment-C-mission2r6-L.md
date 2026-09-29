# Revue indépendante — chantier L (Formats), relance 6 de la mission 2 (préalable M2R5-L-1/-5 et suite d'EC-49)

- Date : 2026-09-28. Relecteur indépendant, **moment C ciblé** (`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à
  P-10). Revue en lecture seule : aucun fichier du dépôt principal modifié, aucun commit ni branche poussés, aucun
  message à une session, aucun modèle d'IA ni service externe utilisé. Reprise d'une revue interrompue par un
  redémarrage (~22:52Z) : copies détachées et fichiers partiels relus puis rejoués, jamais crus sur parole ; copies
  sales restaurées (`rv-l-m2r6-mut` : `wordml.ts` d'une mutation interrompue), essais ré-extraits et ré-exécutés.
- Branche relue : `origin/claude/chantier-l-formats`, **tête `551e7f5`** (inchangée aux `git fetch` de début et de fin).
  - `3f852ac` : préalable M2R5-L-1 (`[^/]*\.rels`) et M2R5-L-5 (casse mixte) ;
  - `551e7f5` : EC-49, M2R5-L-2 à M2R5-L-4, M2R5-L-6 ;
  - `7503869` : accusé de LIV-20260928-2150-L et fusion de la coordination (`4573171`).
  - Code propre : `git diff 7503869 551e7f5`, 16 fichiers (11 sources, 3 tests, 2 docs ; `docs/chantiers/L-formats.md`,
    `docs/formats/MATRICE.md`).
- Assemblage (`origin/claude/cool-curie-c6snmd`) : **`4b9b269`** pour la fusion à blanc et `npm run verify` (à la demande
  de la coordination reçue pendant la revue) ; la branche a avancé à **`5fcf00f`** au `git fetch` final (LIV-…-2300-N
  consignée ; `git diff 4b9b269 5fcf00f` : `docs/chantiers/N-extensions-code.md`, `docs/coordination/LIVRAISONS.md`
  seulement — aucun fichier de L ni aucun fichier visé par les textes L-6). Sur `5fcf00f` :
  `git merge-tree --write-tree` avec `551e7f5` **sans conflit** ; `--statique` et `--chantier L` : « aucun chevauchement
  trouvé ». Le dépôt principal a été fait avancer par le coordinateur (`merge coord-ec25`, fast-forward), pas par la revue.
- Référentiel : `CLAUDE.md` ; demande LIV-20260928-2150-L (`docs/coordination/LIVRAISONS.md` de `52a8d67`) ; revue
  précédente `revues/2026-09-28-moment-C-mission2r5-L.md` (« à corriger ») et ses 162 essais ; `docs/conception/FORMATS.md`,
  `docs/formats/MATRICE.md`, `docs/CONTRACTS.md`, `docs/STATUS.md`, `docs/coordination/ECARTS.md` (EC-31, EC-49), registre ;
  fiche `docs/chantiers/L-formats.md`.
- Méthode : copies détachées `scratchpad/rv-l-m2r6-{assemb,avant,fusion,mut,tete}` (liées au `node_modules` du dépôt),
  toutes retirées à la fin (`git worktree remove --force` puis `prune`) ; lecture du diff et du code ; **rejeu des 162
  essais** de la revue M2R5-L (149 tels quels, 13 attentes adaptées légitimement, dites au constat M2R6-L-1) ; bombes en
  processus séparé (esbuild, génération puis mesure, `node --max-old-space-size=2048`, délai 300 s, une par une) ;
  **21 mutations** sur `git diff 7503869 551e7f5` (hors docs) ; balayage des expressions rationnelles.
- Charge : machine modérément chargée (un processus étranger à ~75 % d'un cœur depuis 15:10 ; charge moyenne 3 à 6 pour
  4 cœurs, 16 Go). Les temps absolus sont majorés.

## Verdict

**Intégrable.** Les six points de la demande sont **faits et prouvés** par lecture et par exécution. Les trois défauts
de la relance 5 (« à corriger ») sont corrigés : budget de nœuds sans exception (M2R5-L-2), borne du **rendu réel**
commune aux quatre moteurs sans faux refus des modèles plausibles (M2R5-L-3), valeurs répétées bornées (M2R5-L-4) ; le
préalable M2R5-L-1 (relations de la racine) et M2R5-L-5 (casse mixte) sont réglés. `npm run verify` **vert** sur la
fusion à blanc. Chevauchements : **aucun**. Constats restants **mineurs** (trous de couverture de test E19/E21 sans défaut
du code livré ; tas transitoire ~1 Go au refus d'une bombe de valeurs répétées, déjà déclaré par L). Avis sur la clôture :
la **mission 2 de L peut être close** après intégration, EC-49 passant à « en partie » avec les restes exacts au
constat M2R6-L-6 (texte L-6, point 5).

## Constats

### Suivi des constats de la revue M2R5-L

| Constat M2R5-L | Gravité | État à `551e7f5` | Preuve |
|---|---|---|---|
| M2R5-L-1 (racine `_rels/.rels` non lue) | bloquant | **corrigé** [démontré] | W1f inversé ; RACINE (tête et assemblage) ; `formats-robustesse-5` ; mutations E1, E2 détectées |
| M2R5-L-5 (casse mixte non testée) | mineur | **corrigé** [démontré] | U3f `_Rels/` ; `isRelsPart` direct ; mutation E3 détectée |
| M2R5-L-2 (contournement 64 octets) | bloquant | **corrigé** [démontré] | Y1a, Y1b inversés ; 5 bombes de contournement refusées ; mutations E4 à E7 détectées |
| M2R5-L-3 (refus de modèles plausibles) | bloquant | **corrigé** [démontré] | Y2b inversé ; `formats-robustesse-7` ; 49 modèles réels ; mutations E8 à E13 détectées |
| M2R5-L-4 (valeurs répétées) | réserve | **corrigé** [démontré] | `docx-scalaire` (paragraphe) ; 20 paragraphes (rendu) ; XLSX de liste ; E14, E15 détectées |
| M2R5-L-6 (bornes par adaptateur non testées) | mineur | **corrigé** [démontré] | `formats-robustesse-7` (DOCX, PPTX, XLSX, ODT) ; E14 à E20 (voir M2R6-L-7) |

### M2R6-L-1 — [démontré] Information : 162 essais rejoués, 13 attentes adaptées légitimement

- Rejeu des 162 essais de la revue M2R5-L sur la tête `551e7f5` (`gen/revue-m2r6-L-essais-origine.log`, puis
  `-essais-rejeu.log` après adaptation) : **13 échecs d'abord**, tous dus à la **correction** des défauts M2R5-L (les
  essais « DÉFAUT » attendaient l'ancien comportement). Adaptations (dites, `gen/essais-2026-09-28-mission2r6-L.test.ts.txt`) :
  W1f inversé (racine lue) ; U4b, W2a, W2b, W3a, W3c : message adapté (refus par le budget de **nœuds** « plus de
  2 000 000 nœuds XML », arrivé avant la borne d'éléments) ; W3b, W3c, W3d : **aperçu désormais refusé aussi** (le budget
  de nœuds s'applique à la lecture du paquet, quelle que soit la méthode) ; Y1a, Y1b inversés (parties précédées de blancs
  comptées) ; Y1c adapté (`checkRenderBudget` retiré) ; Y2b inversé (modèles de 2,2/2,5 Mo acceptés) ; T5a adapté (aperçu
  ODF de 50 M caractères refusé) ; marges des modèles réels (estimation retirée, aperçu réel fait). **Après adaptation :
  162 conformes** (un modèle `.ots` de styles sans `content.xml` reste refusé par un contrôle préexistant, sans rapport
  avec les bornes).

### M2R6-L-2 — [démontré] Fait : relations de la racine du paquet (M2R5-L-1, M2R5-L-5)

- `RELS_PART` (`active-content.ts:51`) et `isRelsPart` (`package.ts:126`) : `[^/]*\.rels` aux deux endroits.
  `isRelsPart('_rels/.rels')` = `isRelsPart('_RELS/.rels')` = `isRelsPart('_Rels/.rels')` = `true` ; `.rels`, `word/.rels`,
  `word/rels/.rels`, `_rels/.rels.xml` = `false`.
- Essai RACINE, tête `551e7f5` **et** assemblage `4b9b269` seul : ressource externe (`attachedTemplate`, `External`) et
  objet OLE interne désignés depuis `_rels/.rels` et `_RELS/.rels` (DOCX) : **signalés** par les deux
  (`gen/revue-m2r6-L-reels.log`… en fait `-essais-*` ; RACINE dans `zz-revue-m2r5-L-racine`). Le signalement perdu à la
  relance 5 est rétabli, DOCX compris (EC-31). U3f `_Rels/` (casse mixte) : signalé.

### M2R6-L-3 — [démontré] Fait : budget de nœuds sans exception (M2R5-L-2)

- `looksLikeXml` **retiré** ; `checkNodeBudget` compte **toutes** les entrées (`package.ts:79`), UTF-16 majoré par ses
  octets nuls. Bombes de contournement de la revue M2R5-L, tas plafonné à 2 048 Mo (`gen/revue-m2r6-L-bombes-contournements.log`) :
  - `docx-texte-blancs` (64 fins de ligne, 10 M `a<!---->`) : **refusé** « plus de 2 000 000 nœuds XML » en **0,34 s**,
    tas 5 Mo (mémoire épuisée en 77 s à la relance 5) ;
  - `docx-texte-pref` (1 caractère) : refusé en 0,29 s, tas 5 Mo (67 s avant) ;
  - `docx-multi-pref` (8 en-têtes, 64 espaces) : refusé « plus de 4 000 000 nœuds au total » en 0,40 s, tas 5 Mo (139 s avant) ;
  - `odt-liste-pref` (aperçu, 64 fins de ligne) : **refusé** par la borne du rendu en 0,27 s, tas 28 Mo (aperçu fait,
    1 148 Mo avant).
- Originales confirmées refusées, tas 5–6 Mo, moins de 0,35 s : `docx-comm`, `odt-liste`, `odt-espaces` (borne des
  caractères ODF), `odt-entites`, `xlsx-types`, `pptx-types`, `xlsx-dessin`, et **`docx-comm-u16`** (UTF-16 avec BOM),
  désormais refusé par le budget de nœuds (« sans objet » à la relance 5) (`gen/revue-m2r6-L-bombes-origine.log`).

### M2R6-L-4 — [démontré] Fait : borne du rendu réel, aucun faux refus (M2R5-L-3, M2R5-L-4)

- `checkRenderBudget` (estimation) **retiré** ; classe `RenderBudget` (`wordml.ts`) commune aux quatre moteurs (DOCX,
  ODF, DrawingML, XLSX) : texte produit ≤ **50 000 000** caractères, nœuds produits ≤ **4 000 000**, comptés au fil du
  rendu (valeurs insérées, lignes clonées, texte fixe des cellules ajoutées) ; refus français dès le dépassement. Un
  paragraphe examiné pour ses emplacements est borné à **2 000 000** caractères (`checkParagraphChars`).
- **Aucun faux refus** (`formats-robustesse-7`, dans `npm run verify` ; Y2b inversé ; marges) :
  DOCX de 2,2 Mo de XML avec 500 lignes de liste ; registre de 5 000 lignes à titres de 1 000 caractères ; XLSX de
  125 000 cellules stylées avec 400 lignes ; **classeur de 300 000 cellules remplies lu, 340 000 refusé** par le budget
  d'une partie ; **`Candy.otp` réel avec une liste de 2 000 lignes** : aperçu fait ; 49 modèles réels de LibreOffice
  (`formats-reels`, `-bench`) : aperçu réel (liste de 2 000 lignes) fait pour chacun.
- Bombes refusées : `docx-scalaire` (un paragraphe, 2 M `{{projet}}`) refusé à l'inspection (borne de paragraphe) en
  0,20 s, tas 25 Mo ; en 20 paragraphes (`gen/revue-m2r6-L-scal20.cjs`) refusé au rendu par le texte (valeur 200) puis
  par les nœuds (valeur 20). **Réserve (voir M2R6-L-5).** Paragraphe géant sur `read()` : refusé aussi (tas 45 Mo).

### M2R6-L-5 — [démontré] Mineur (déjà déclaré par L) : tas transitoire ~1 Go au refus d'une bombe de valeurs répétées

- La bombe M2R5-L-4 en **20 paragraphes** (chacun 100 000 `{{projet}}`, chacun sous la borne de 2 M caractères) est
  refusée au rendu — par le texte (valeur de 200 caractères, **880 Mo** de tas, 3,8 s) ou par les nœuds (valeur de 20
  caractères, **1 161 Mo** de tas, 4,4 s ; `gen/revue-m2r6-L-scal20.cjs`). Le refus survient bien (pas d'épuisement,
  plafond 2 048 Mo), mais après un pic de tas d'environ 1 Go, parce que chaque paragraphe est atomisé et rendu jusqu'au
  dépassement de la borne. **L l'a déclaré** dans sa fiche (« bombe en vingt paragraphes : tas d'environ 950 Mo au
  refus »). Portée pratique faible (un document réel n'a pas 2 M d'emplacements) ; laissé en réserve, sans blocage.
  Amélioration possible (non demandée) : vérifier la borne aussi par paragraphe examiné.

### M2R6-L-6 — [démontré] Fait : borne de cellules alignée ; EC-49 « en partie »

- Déclaration des classeurs (`documents.ts:430`) : « une cellule remplie compte environ 6 nœuds, soit au plus environ
  300 000 cellules par feuille et 650 000 pour le classeur (XLSX) » — cohérent avec le refus mesuré (340 000 cellules
  refusées, 300 000 lues). La borne déclarée de 1 000 000 de cellules et le budget de 2 000 000 de nœuds coexistent :
  le budget de nœuds passe avant, ce qui est désormais écrit dans le contrat et la déclaration. EC-49 reste **ouvert
  « en partie »** (restes au texte L-6, point 5) : le tas transitoire du rendu (M2R6-L-5) est le seul reste mesuré.

### M2R6-L-7 — [démontré] Mineur : trois mutations non détectées par la suite de L (dont deux trous de test)

- Sur `git diff 7503869 551e7f5`, **21 mutations, 18 détectées** par les tests de L (voir « Mutations »). Non détectées :
  - **E20** (borne du texte 50 M → 500 M) : non détectée par la suite de L, mais **détectée par les essais de la revue**
    (T5a, Y : 7 échecs). Trou de couverture de L, couvert par la revue.
  - **E19** (texte produit d'une cellule XLSX de liste non compté ; seuls les nœuds `CELL_NODES` restent) : **non
    détectée** par la suite de L **ni** par les essais de la revue. Le **code livré est correct** : une bombe XLSX de
    1 000 lignes à valeurs de 60 000 caractères est refusée (« texte produit dépasserait 50 000 000 caractères », tas
    6 Mo ; `gen/revue-m2r6-L-xlsxfill.cjs`). C'est un **trou de test** (aucun essai n'emploie une valeur de liste XLSX
    volumineuse ; seul le texte fixe est testé), pas un défaut.
  - **E21** (phrase « environ 6 nœuds par cellule » retirée de la déclaration) : non détectée — c'est une chaîne de
    documentation, jamais affirmée par un test. Cosmétique.
- Correction proposée (mineure, non bloquante) : un essai XLSX avec une valeur de liste volumineuse (borne du texte
  produit par cette voie) ; un essai qui pince le seuil de 50 M caractères pour un adaptateur.

## Mutations

Copie `rv-l-m2r6-mut` à `551e7f5`, 21 fichiers de tests (les fichiers `formats*` de L, dont `formats-robustesse-7`),
**référence 414 tests réussis** (`gen/revue-m2r6-L-mutations-reference.log` → `-ref2.log`). Fichier restauré après chaque
mutation (copie vérifiée propre à la fin). Script : `gen/revue-m2r6-L-mutations.py`. Un délai dépassé ou une erreur de
typage compte comme détecté.

| # | Mutation | Fichier | Résultat (tests de L) |
|---|---|---|---|
| E1 | `[^/]*`→`[^/]+` dans `RELS_PART` (racine non lue) | `active-content.ts` | détectée |
| E2 | `[^/]*`→`[^/]+` dans `isRelsPart` | `package.ts` | détectée |
| E3 | drapeau `i` retiré de `RELS_PART` (casse mixte) | `active-content.ts` | détectée |
| E4 | `looksLikeXml` réintroduit (parties précédées de blancs sautées) | `package.ts` | détectée |
| E5 | budget d'une partie retiré | `package.ts` | détectée |
| E6 | budget du fichier retiré | `package.ts` | détectée |
| E7 | budget d'une partie ×10 | `package.ts` | détectée |
| E8 | borne du texte produit retirée (`RenderBudget.chars`) | `wordml.ts` | détectée |
| E9 | borne des nœuds produits retirée (`RenderBudget.nodes`) | `wordml.ts` | détectée |
| E10 | borne du texte produit ×10 (50 M→500 M) — via une autre voie | `wordml.ts` | détectée |
| E11 | texte non accumulé (`chars += 0`) | `wordml.ts` | détectée |
| E12 | borne d'un paragraphe examiné retirée | `wordml.ts` | détectée |
| E13 | `elementTextSize` ignore les espaces `text:s` | `wordml.ts` | détectée |
| E14 | texte des lignes DOCX non compté (`rowSize` à 0) | `wordml.ts` | détectée |
| E15 | valeurs insérées DOCX non comptées (`sdt`) | `wordml.ts` | détectée |
| E16 | texte des lignes ODF non compté | `odf.ts` | détectée |
| E17 | texte des lignes DrawingML (PPTX) non compté | `drawingml.ts` | détectée |
| E18 | texte fixe des cellules ajoutées XLSX non compté | `xlsx-template.ts` | détectée |
| E19 | **texte produit des cellules XLSX (fill) non compté** | `xlsx-template.ts` | **NON détectée** (revue : non plus ; code réel correct : M2R6-L-7) |
| E20 | **borne du texte produit ×10 (50 M→500 M)** | `wordml.ts` | **NON détectée** (essais de la revue : détectée) |
| E21 | phrase « ~6 nœuds par cellule » retirée (déclaration) | `documents.ts` | **NON détectée** (chaîne de doc, cosmétique) |

Bilan : **21 mutations, 18 détectées**. Non détectées : E19 (trou de test ; code correct, démontré), E20 (détectée par
les essais de la revue), E21 (documentation). Aucune ne révèle un défaut du code livré.

## Chevauchements

- `node scripts/controle/check-overlaps.mjs --statique` et `--chantier L` sur une copie de l'assemblage `4b9b269`, puis
  sur `5fcf00f` (tête finale), puis sur la fusion à blanc : **« aucun chevauchement trouvé »**, sortie 0 (L : `551e7f5`,
  base commune `4573171`, 41 commits non intégrés = toute la branche) ; aussi dans `npm run verify` (frontières
  « conformes »). Journaux `gen/revue-m2r6-L-overlaps-*`.
- `git merge-tree --write-tree 5fcf00f 551e7f5` : **sans conflit**.
- Fichiers de `git diff 7503869 551e7f5` (16) : tous dans « Fichiers attribués » de la fiche de L
  (`src/core/documents/**`, `src/core/formats/**`, `src/core/presentations/**`, `src/core/spreadsheets/**`,
  `src/backend/modules/documents/**`, tests `formats*`, `docs/formats/**`, fiche). **Aucun fichier de la coordination**
  (`docs/coordination/**`, `docs/STATUS.md`, `docs/CONTRACTS.md`, `docs/conception/**`, `docs/chantiers/controle/**`,
  `scripts/**`, `package*.json`), **ni de K, M, N**. **Aucune migration** (`migrations-frozen` : 24 réussis, 1 ignoré).
- Réutilisations imposées [lu] : un seul analyseur XML (`xml.ts` inchangé ; `RenderBudget`, `elementNodeCount`,
  `elementTextSize`, `checkParagraphChars` ajoutés à `wordml.ts`, additifs ; `xlsx-template.ts` prend un budget
  optionnel, additif ; utilisateurs `imports/xlsx.ts`, `connectors/xlsx-sheet.ts` non touchés, tests verts) ; un seul ZIP.
- **Verdict (P-3) : aucun chevauchement trouvé.**

## Commandes et résultats

| Commande (copie temporaire) | Résultat |
|---|---|
| Fusion à blanc : copie de `4b9b269`, `git merge --no-edit 551e7f5` (commit local `7e0f4dc`), `npm run verify` | **sortie 0** ; typage vert ; frontières « conformes » ; « aucun chevauchement trouvé » ; **123 fichiers (1 ignoré), 1 481 tests réussis, 4 ignorés** ; **e2e : 61 réussis** (4,3 min) ; durée verify 367 s ; `gen/revue-m2r6-L-verify-fusion.log` |
| 162 essais de la revue M2R5-L, tête `551e7f5`, tels quels | 149 réussis, **13 échecs** (comportement corrigé) ; `gen/revue-m2r6-L-essais-origine.log` |
| Mêmes 162 essais, 13 attentes adaptées (dites, M2R6-L-1) | **162 réussis** ; `gen/revue-m2r6-L-essais-rejeu.log`, `-reels.log` |
| Bombes de contournement (M2R5-L-2/-3), 5 cas, tête `551e7f5` | **5 refus français, 0,2 à 0,4 s, tas 5 à 28 Mo** ; `gen/revue-m2r6-L-bombes-contournements.log` |
| Bombes d'origine (M2R3/M2R4-L), 8 cas | **8 refus français, 0,13 à 0,35 s, tas 5 à 6 Mo** (UTF-16 compris) ; `gen/revue-m2r6-L-bombes-origine.log` |
| Bombe M2R5-L-4 en 20 paragraphes (valeurs 200 puis 20) | refus au rendu (texte, puis nœuds) ; **tas 880 puis 1 161 Mo** (M2R6-L-5) ; `gen/revue-m2r6-L-scal20.cjs` |
| Paragraphe de 20 M caractères, `inspect` et `read` | refus « paragraphe … plus de 2 000 000 caractères », tas 25 et 45 Mo ; `gen/revue-m2r6-L-readpara.cjs` |
| XLSX de liste, 1 000 lignes × valeur de 60 000 caractères (code réel) | **refus** « texte produit … 50 000 000 caractères », tas 6 Mo (E19 : trou de test, pas défaut) ; `gen/revue-m2r6-L-xlsxfill.cjs` |
| Mutations (21) et rejeu des non détectées contre les essais | 18 détectées ; E19, E20, E21 non (voir « Mutations » et M2R6-L-7) ; `gen/revue-m2r6-L-mutations.log` |
| Balayage des expressions rationnelles (`gen/revue-m2r3-L-regex.cjs`) | `7503869` et `551e7f5` : **129 littéraux chacun, aucun `new RegExp`, aucun suspect nouveau** (seuls `sources.ts:446` et `odt.ts:97`, déjà examinés) ; `gen/revue-m2r6-L-regex-*.json` |
| `--statique`, `--chantier L` (assemblage `4b9b269`, `5fcf00f`, fusion) ; `merge-tree 5fcf00f 551e7f5` | sortie 0 ; « aucun chevauchement trouvé » ; sans conflit |
| `npm run licenses` (fusion) | sortie 0 ; `package.json` et `package-lock.json` identiques à l'assemblage ; `gen/revue-m2r6-L-licenses.log` |
| `npm run formats:matrice` (fusion) | sortie 0 ; 10 tests ; `MATRICE.md` régénérée sans diff ; `gen/revue-m2r6-L-matrice.log` |
| `migrations-frozen` (fusion) | 24 réussis, 1 ignoré ; aucune migration ; `gen/revue-m2r6-L-migrations.log` |
| Densité du décompte de nœuds sur des binaires réels (polices, images, WAV, BMP, aléatoire) | 76 à 3 900 nœuds/Mo, ~1 700 en moyenne : un média de 50 Mo (plafond) compte au plus ~130 000 nœuds, loin des 2 000 000 → **aucun faux refus** par le budget sur des binaires ; `gen/revue-m2r6-L-densite` (mesure) |

## Non vérifié

- **Ouverture réelle dans Word, Excel, PowerPoint** (non installés) : usage par Word d'une relation externe de la racine
  du paquet (M2R5-L-1). LibreOffice 24.2 est installé : seuls ses modèles livrés ont servi (49 modèles, `formats-reels`) ;
  aucune ouverture par LibreOffice des fichiers fabriqués de la revue.
- Plafond mémoire du processus principal d'Electron : non mesuré (Node, tas 2 048 Mo) ; le pic ~1 Go de M2R6-L-5 est
  mesuré dans un processus de test.
- Tailles réelles des modèles Word/Excel d'un utilisateur : [hypothèse] largement sous les bornes ; non mesuré sur des
  fichiers Microsoft.

## Demandes au coordinateur

1. **Intégrer la relance 6 de L (`551e7f5`).** Les six points sont prouvés ; les trois défauts « à corriger » de la
   relance 5 sont réglés ; aucune régression ; `npm run verify` vert ; chevauchements nuls. Constats restants mineurs
   (M2R6-L-5 réserve déclarée ; M2R6-L-7 trous de test).
2. **Avis sur la clôture de la mission 2 de L : favorable après intégration.** EC-49 passe à « ouvert, en partie » avec
   les restes exacts ci-dessous. Réserve à porter : le rendu d'une bombe de valeurs répétées est refusé mais après un
   pic de tas ~1 Go (M2R6-L-5) ; portée pratique faible.
3. **Prévenir N (P-9)** : aucune modification de N requise ; avec M2R5-L-1 corrigé, une extension qui apporte un DOCX
   dont la racine désigne une ressource externe redevient un constat bloquant, comme dans l'assemblage.
4. **Suivi (mineur, non bloquant, L)** : ajouter un essai XLSX à valeur de liste volumineuse (borne du texte produit par
   cette voie ; mutation E19) et un essai pinçant le seuil de 50 M caractères (mutation E20).
5. **Textes de report L-6** (à appliquer à l'intégration ; ils remplacent la **variante B** des textes de la revue
   M2R5-L, désormais unique — la relance 6 est intégrée telle quelle ; `<commit>` = commit intégré) :

   - **(1) `docs/conception/FORMATS.md`** §3.2, remplacer les lignes `.xlsx` (l. 70), `.xlsm, .xltx, .xltm` (l. 71) et
     `.ods, .ots` (l. 74) ; §3.3, remplacer `.pptx, .potx, .ppsx` (l. 82) et `.odp, .otp, .fodp` (l. 85) — **identiques
     aux textes (1) de la revue M2R5-L, point 5** (les extensions et les colonnes I/P/G/E ne changent pas ; deux lignes
     scindées : `.xltx`, `.fodp`). Preuves à jour : `formats-robustesse-5`, `-6`, `-7`, `formats-reels`.
   - **(1 suite) `docs/STATUS.md`, UC-23 à UC-28**, ajouter : « chantier L, mission 2 (intégrée le <date>, `<commit>`) :
     classeurs (`.xlsx`, `.xltx`, `.ods`, `.ots`) et présentations (`.pptx`, `.potx`, `.ppsx`, `.odp`, `.otp`) comme
     modèles, couverts (matrice `docs/formats/MATRICE.md`, qui fait foi) ; contenu actif des classeurs et des
     présentations détecté (parties XML au sens de la RFC 7303 ou lues par L, quel que soit leur nom ; noms comparés en
     casse ASCII ; parties binaires et images jamais lues comme XML) ; macros, objets incorporés, contrôles ActiveX et
     feuilles de macros repérés aussi par le type de relation et le type déclaré, **parties de relations `_rels/` de toute
     casse et relations de la racine du paquet comprises, DOCX compris** (EC-31) ; lecture bornée : classeurs dès
     l'inspection (cellules, caractères), texte ODF par partie (ODT compris), 256 niveaux par partie ; **dès la lecture du
     paquet, 2 000 000 de nœuds XML par partie et 4 000 000 par fichier (éléments, attributs, textes, commentaires ;
     environ 6 nœuds par cellule remplie d'un classeur — au plus ~300 000 cellules par feuille, ~650 000 par classeur),
     3 000 000 d'éléments par partie en défense** ; **aperçu et génération arrêtés et refusés dès que le texte réellement
     produit (lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères ou 4 000 000 de nœuds ; un
     paragraphe de plus de 2 000 000 de caractères est refusé** (EC-49 en partie : reste le pic de mémoire du rendu d'un
     document à emplacements répétés en très grand nombre — revue M2R6-L) ; métadonnées des paquets OOXML (DOCX compris)
     lues selon le type déclaré ; divergences des présentations PowerPoint non relues (dit) ; ouverture réelle dans Excel,
     Calc, PowerPoint, Impress : recette ».
   - **(2) `docs/CONTRACTS.md`**, nouvelle ligne : « 2026-09-28 | Module `documents` (L, mission 2) | `TEMPLATE_FORMATS`
     = `['docx','odt','ods','odp','xlsx','pptx']` ; `documents.divergences` rend `unavailable` pour un `.pptx` ; lecture
     bornée, refus `VALIDATION` en français : classeur XLSX au-delà de 1 000 000 de cellules, de 20 000 000 de caractères
     ou de 32 767 par cellule ; classeur ODS au-delà de 2 000 000 de cellules (répétitions comprises), 20 000 000 de
     caractères ou 32 767 par cellule ; toute partie de texte ODF au-delà de 20 000 000 de caractères (`text:s` sur 1 000
     au plus) ; tout format : partie de plus de 256 niveaux ; **dès la lecture du paquet (toute méthode), partie de plus
     de 2 000 000 de nœuds XML (`details.part`, `details.maxNodes`) ou fichier de plus de 4 000 000 au total (un XLSX
     compte ~6 nœuds par cellule remplie : ~300 000 cellules par feuille passent avant la borne de 1 000 000) ; partie de
     plus de 3 000 000 d'éléments en défense ; `documents.previewTemplate` et `documents.generate` : refus « Rendu
     impossible » dès que le texte produit dépasse 50 000 000 de caractères (`details.maxChars`) ou 4 000 000 de nœuds
     (`details.maxNodes`), et un paragraphe examiné de plus de 2 000 000 de caractères est refusé** ; génération ODS
     refusée quand la liste dépasserait la ligne 1 048 576 ; `documents.inspectFile` d'un paquet OOXML (DOCX compris) :
     `identifying`/`unreadable` sur les parties XML au sens du type déclaré (RFC 7303, casse ASCII) ; `activeContent`
     signale macro, objet incorporé, contrôle ActiveX, feuille de macros par relation (`_rels/` de toute casse, **racine
     comprise**) ou type déclaré, quel que soit le chemin ; `templateExtensions()` rend 13 suffixes | additif, sauf les
     bornes (plus strictes : nœuds par partie et par fichier, texte et nœuds produits au rendu, paragraphe examiné), la
     sélection des métadonnées et le contenu actif des DOCX ; un appelant qui compare la liste des suffixes à une liste
     fixe doit être revu (extensions, N : fait) ».
   - **(3) Registre, mettre à jour les lignes existantes, sans en créer** (P-1) :
     - `UC23.formats-classeurs-modeles` : état « intégré » + `<commit>` ; fichiers
       `src/core/spreadsheets/{ods,xlsx-template}.ts`, `src/backend/modules/documents/xlsx.ts`, adaptateur `ods` dans
       `src/backend/modules/documents/odt.ts` ; réutilise `src/core/imports/xlsx.ts` et `src/core/connectors/xlsx-sheet.ts` ;
       preuves `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-robustesse{,-2,-3,-4,-5,-6,-7}.test.ts`,
       `tests/integration/formats-robustesse.test.ts`.
     - `UC23.formats-presentations` : même mise à jour ; fichiers `src/core/presentations/drawingml.ts`,
       `src/backend/modules/documents/pptx.ts`, adaptateur `odp` dans `odt.ts` ; preuves idem plus
       `tests/unit/formats-reels.test.ts`.
     - `UC23.contenu-actif` : ajouter « étendu aux classeurs et présentations (toute partie XML au sens de la RFC 7303 ou
       lue par L, quel que soit son nom ; noms en casse ASCII ; parties binaires et images jamais lues comme XML) ;
       macros, objets incorporés, contrôles ActiveX et feuilles de macros repérés aussi par le type de relation (parties
       `_rels/` de toute casse, **racine du paquet comprise**) et le type déclaré, quel que soit le chemin, DOCX compris
       (EC-31), mission 2 de L, `<commit>` ; preuves `tests/unit/formats-robustesse-4.test.ts`, `-5.test.ts` ».
     - `UC23.formats-suites` et `UC40.fournisseurs-documents` : ajouter FMT-2 (partie modèles) et FMT-3, et le champ
       `readsBack` de `DocumentFormatAdapter`.
     - `TECH.xml` : remplacer « **EC-49 (à faire, L)** : borne de nœuds par partie et borne de l'aperçu rendu (revue
       M2R3-L-4) » par : « EC-49 **en partie** (mission 2 de L, `<commit>`) : `rawElementsExceed` (3 000 000 d'éléments
       par partie) et `rawNodeCount` (nœuds comptés sur les octets, UTF-16 majoré), ajouts additifs à `xml.ts`, `parseXml`
       inchangé ; budget de nœuds à la lecture du paquet (2 000 000 par partie, 4 000 000 par fichier, toutes parties
       comptées) et borne du texte et des nœuds réellement produits au rendu (50 000 000 caractères, 4 000 000 nœuds,
       commune aux quatre moteurs), `package.ts`, `wordml.ts` ; tests `formats-robustesse-4` à `-7` ; reste (revue
       `revues/2026-09-28-moment-C-mission2r6-L.md`, M2R6-L-5) : pic de tas ~1 Go au refus du rendu d'un document à
       emplacements répétés en très grand nombre ».
   - **(4) `docs/coordination/ECARTS.md`, EC-49** : garder « ouvert » ; remplacer le passage « en cours (L, relance 4…) »
     et la suite par : « **En partie** (mission 2 de L, `<commit>`) : budget de 2 000 000 de nœuds XML par partie et de
     4 000 000 par fichier, compté à la lecture du paquet, **toutes les parties comptées** (parties précédées de blancs ou
     de texte comprises, UTF-16 majoré ; M2R5-L-2 corrigé) ; 3 000 000 d'éléments par partie en défense ; borne du texte
     et des nœuds **réellement produits** au rendu (50 000 000 caractères, 4 000 000 nœuds), commune aux quatre moteurs, et
     borne d'un paragraphe examiné (2 000 000 caractères) : aucun faux refus des modèles plausibles (DOCX 2,2 Mo/500
     lignes, XLSX 2,5 Mo/400 lignes, `Candy.otp`/2 000 lignes, classeur de 300 000 cellules) ; toutes les bombes de
     M2R3-L-4, M2R4-L-2 et de la revue M2R5-L refusées en français en 0,2 à 0,4 s, tas 5 à 28 Mo. Reste (revue
     `revues/2026-09-28-moment-C-mission2r6-L.md`, M2R6-L-5) : le refus du rendu d'un document à emplacements répétés en
     très grand nombre survient après un pic de tas d'environ 1 Go (portée pratique faible) ».
   - **(5) N** : rien à livrer.
6. **Recette.** Word lèverait l'hypothèse de M2R5-L-1 (relation externe de la racine) ; LibreOffice, installé, peut
   produire des modèles réels plus grands pour éprouver la borne du rendu.

---

Faits vérifiés : [démontré] (exécution), [lu] (lecture du code). Hypothèses : [hypothèse]. Propositions : « Correction
proposée ». Journaux et essais : `scratchpad/gen/revue-m2r6-L-*`, `scratchpad/gen/essais-2026-09-28-mission2r6-L.test.ts.txt`.
