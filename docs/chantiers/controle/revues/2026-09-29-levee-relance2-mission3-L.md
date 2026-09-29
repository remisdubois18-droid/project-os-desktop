# Vérification ciblée de levée : relance 2 de la mission 3 du chantier L

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** J'ai travaillé en lecture seule sur le dépôt principal : ni commit, ni push, ni checkout, ni écriture. Seul un `git fetch` a été fait. `git status` est vide au début et à la fin. Mon travail s'est fait dans le worktree jetable `$SP/lev-L`, sur `c3fd00d`, avec un lien vers `$SP/wt-ec25/node_modules`. J'ai retiré le lien, puis le worktree (`git worktree remove --force`, puis `git worktree prune`). La cible `wt-ec25/node_modules` est intacte. Le `prune` a aussi effacé l'entrée périmée `rev-kit`, dont le dossier avait déjà disparu ; ce worktree n'était pas à moi. Les essais n'ont pas été versionnés ; leur copie est dans `$SP/essais-lev-L.test.ts.txt`. Mes tests ont tourné en même temps que ceux des autres relecteurs : charge de 14 à 18 sur 4 cœurs pendant la plus grande partie de la revue, puis 1 à 2 à la fin.

**Têtes vérifiées**
- Chantier L (`origin/claude/chantier-l-formats`) : **`c48bcf0`** au début et à la fin. Commits `6d4b16a` (accusé, parent `d1f6784`), `6d7f7aa` (code et tests, 13:09Z) et `c48bcf0` (compte rendu, 13:16Z).
- Assemblage (`origin/claude/cool-curie-c6snmd`) : **`c3fd00d`** au début et à la fin.

**Fusion à blanc**
- `$SP/lev-L` = `c3fd00d` + `git merge --no-edit origin/claude/chantier-l-formats` donne la fusion locale `26183b8`, **sans conflit** : 25 fichiers, +462 −62.
- `git merge-tree --write-tree` de L avec K `117e697`, M `363866c`, N `9af5d95` et G `f5324f8` : sans conflit. Aucun fichier de L n'est modifié par ces branches.
- Assemblage de la coordination `wt-mc3` `e4680bc` = `c3fd00d` + L `c48bcf0` + G `f5324f8` + M `363866c` + K `117e697` + N `9af5d95`. Son journal est résumé ci-dessous.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `node scripts/controle/check-overlaps.mjs --chantier L` | lev-L | Sortie 0. Assemblage `c3fd00d`. Bloquants nouveaux 0, déjà connus 0, à examiner 0, informations 0. Note : « L : base commune d1f6784, 3 commit(s) non intégré(s) ». **« Verdict : aucun chevauchement trouvé »**. |
| `npm run formats:matrice` | lev-L | 10 tests réussis, sortie 0. `git status` vide : **matrice régénérée identique**. |
| `npm run typecheck` | lev-L, avant l'ajout des essais | Sortie 0. |
| `npx vitest run` sur 37 fichiers ciblés : `active-content`, `content-review`, `documents*`, `formats-*` (dont `formats-robustesse` à `-8`), `imports`, `xlsx-sheet`, `files` en unitaire ; `documents*`, `formats-*` (dont `formats-robustesse`), `imports`, `connectors`, `connectors-formats` en intégration | lev-L, charge de 14,7 à 18,2 | **37 fichiers réussis ; 630 tests réussis, 3 ignorés (633)**, 147,2 s. Journal : `$SP/lev-L-vitest-cible.log`. |
| Mes essais `zz-lev-l3` (E1, E3, E4b, E6) | lev-L | 4 tests réussis. Au premier passage, E3 a échoué à cause d'une erreur de ma part : j'attendais 2 cellules raccourcies, alors que j'avais ajouté une 3e valeur longue. Après correction, tout est vert. |
| Analyse XML stricte par **expat 2.6.1** (Python) des parties produites par E1 et E3 | `$SP/lev-L-out2` | **50 parties, toutes les 50 bien formées**, dont 5 `xl/workbook.xml` (4 libellés piégés, plus E3) et les `content.xml` de l'export `.ods`. |
| Relevé des temps de `formats-robustesse-8` (copie de son premier bloc avec affichage) | lev-L, charge 17,5 | Refus en 2 565 à 8 419 ms, pour des bornes calculées de 23 956 à 56 944 ms. Tas de 46 à 190 Mo. |
| Même relevé, au repos (charge 1,2), en 5 passages | lev-L | Refus en 1 327 à 5 030 ms, pour des bornes de 15 000 à 18 957 ms. **Tas de 115 à 223 Mo.** |
| Mesures de `referenceMs()` (15 par série) | lev-L | Charge 17,3 : 20,9 à 52,5 ms. Charge 7,6 : 14,6 à 42,8 ms. Charge 1,1 : 9,3 à 15,1 ms (valeur nominale du code : 15). |
| Mutations sur les corrections (script `levL3/mutations.py`) et mutations du plan du rendu | lev-L | Voir « Mutations ». `git status` de `src` propre après chaque mutation. |
| Journal de la coordination `$SP/verify-mc3.log` (terminé) | `wt-mc3` `e4680bc` (cinq branches) | **`exit=0`**. Frontières conformes. `--statique` : 0 bloquant, 5 informations (CH-33, CH-08, hors L). Vitest : **153 fichiers réussis, 1 ignoré ; 1 806 tests réussis, 7 ignorés**, 103,0 s. E2E : **71 réussis, 1 ignoré**, 4,9 min. Sont verts `documents-export-vues` (troncature affichée), `documents-macros` (nouveau), `documents` (×3), `documents-exemple` et `formats`. |

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| R1-L-1 (réserve) | **levé** | [V] `sheetNameOf` passe par `xmlSafeText`. **E1**, quatre libellés de vue piégés :<br>– « `Vue\u000Bpiégée\u0001X` » donne « Vue piégéeX » ;<br>– un libellé fait de contrôles, de `[ ] : * ? / \`, de U+FFFE, U+FFFF et d'une moitié isolée donne « Vue » ;<br>– 30 « v » suivis d'un émoji à la coupe donnent 30 « v » ;<br>– un libellé fait seulement de U+000C, U+000B et U+0001 donne « Vue ».<br>Toutes les parties `.xlsx` et `.ods` sont bien formées selon expat (50 sur 50). Le détecteur du chantier ne trouve rien. `inspectFile` relit les deux formats. Le test du chantier contrôle chaque partie. Mutations ML1 et ML9 détectées. |
| R1-L-2 (réserve) | **levé** | [V] Il ne reste aucune borne de temps fixe dans `formats-robustesse` à `-8` ni dans l'intégration `formats-robustesse` (recherche des `toBeLessThan(<nombre>)`) : tout passe par `scaledBound`, sauf les deux bornes relatives de `-7` et le rapport relatif de `-3` (T16). Sous charge : la suite ciblée est verte à une charge de 15 à 18, et `-8` garde une marge d'au moins 2,9 fois à la charge 17,5 (pptx 20 : 8 419 ms pour une borne de 25 353 ms). Le retrait du plan reste détecté (voir « Mutations ») : par la borne relative de `-7` pour DOCX et PPTX, et par `-8` pour les trois moteurs, surtout grâce au processus enfant (manque de mémoire, délai dépassé). Réserves d'information : LL3-2 à LL3-4. |
| R1-L-3 | **levé** | [V] **E4b** : le fichier fabriqué renommé `.docm`, `.xlsm` ou `.pptm` (type à macros déclaré pour une partie inexistante) est **refusé**, avec « … le type de sa partie principale (…) ne correspond pas à son extension ». Variantes :<br>– `PartName` de la partie principale en majuscules : accepté (l'OPC ignore la casse ASCII) ;<br>– deux `Override` pour la partie principale : le premier fait foi, refus ;<br>– les 6 vrais fichiers à macros du corpus sont acceptés.<br>Mutations ML2, ML7 et ML8 détectées. Effet de bord : LL3-5. |
| R1-L-4 | **levé** | [V] **E3**, en `.xlsx` et en `.ods` :<br>– 32 766 « a » suivis d'un émoji donnent une cellule relue de 32 766 caractères, sans U+FFFD ;<br>– 32 765 « e » suivis d'un émoji gardent la paire entière (32 767 unités) ;<br>– 32 767 caractères sont gardés ; 32 768 deviennent 32 767 ;<br>– `truncated` = 3 ; `inspectFile` accepte.<br>Le nom de feuille est coupé sans séparer de paire (E1). Mutation ML3 détectée. |
| R1-L-5 | **levé** | [V] `views.ts` décrit les limites format par format ; la matrice régénérée est identique. E1 le confirme : en `.xlsx`, les contrôles sont gardés en `_xHHHH_` ; en `.ods`, ils sont retirés, et U+000B et U+000C deviennent des sauts de ligne. Reste une imprécision : LL3-7. |
| R1-L-6 | **levé** | [V] « le logiciel qui ouvre les documents produits » figure dans les deux dialogues. Il ne reste aucun « traitement de texte » dans les fichiers de L. Remarque de rédaction : LL3-6. |
| R1-L-7 | **levé** | [V] **E6** : l'export d'un modèle vers `absent/plus-loin/` crée le dossier, avec et sans anonymisation. Le `.part` et le `.tmp` voisins sont conservés dans les deux cas. Si un parent est un fichier, l'export est refusé avec un message (`INTERNAL`). Mutation ML4 détectée. |
| R1-L-8 | **levé** | [V] Deux e2e sont verts dans le journal de la coordination : `documents-export-vues` (étape 3, « 1 cellule(s) raccourcie(s) à 32 767 caractères ») et `documents-macros` (« Ce document contient les macros du modèle … »). |
| R1-L-9 | **levé** (comme proposé) | [V] Fonction pure `checkExportCells`, testée à la limite : 1 000 000 de cellules acceptées, 1 000 001 refusées. ML5 (`>=`) détectée. Reste LL3-1 : l'appel depuis `exportView` n'est pas testé. |
| R1-L-10 | **levé** (part de L) | [V] Test d'intégration : un modèle `.docm` publié sous l'ancienne règle, avec un type sans macros, voit sa génération refusée avec un message clair, et rien n'est généré. Le journal des contrats relève de la coordination (déjà fait). |

## Nouveaux constats (identifiants LL3-1…)

Étiquettes : [V] fait vérifié, [H] hypothèse, [P] proposition.

| N° | Gravité | Constat et preuve | Proposition [P] |
|---|---|---|---|
| LL3-1 | mineur (tests) | [V] Mutation ML6 : l'appel `checkExportCells(rows.length, header.length)` supprimé d'`exportView` n'est **pas détecté** (témoin ML0 et ML6 : 525 réussis, 3 ignorés). Seule la fonction pure est testée ; son raccordement à l'API ne l'est pas. La borne reste contrôlée après le chargement et le calcul de la table (inchangé). | Un test d'API avec une limite injectable, ou un espion qui vérifie l'appel. |
| LL3-2 | information | [V] Le travail de référence de `timing.ts` utilise `parseXml`, c'est-à-dire du code sous test. Mutation MT1 (`parseXml` rendu quadratique en nombre d'éléments frères) : la médiane de la référence passe de 22,8 ms (charge 7,6) à 112,8 ms (charge 8,4), soit environ 5 fois. Les bornes de `-8` montent alors à 100 722 à 139 976 ms. MT1 n'est détectée ni par `-2`, ni par `-3`, ni par l'intégration `formats-robustesse`, que les bornes soient ajustées ou fixes (50 réussis dans les deux cas). Aucun masquage n'est donc démontré ici. [H] Une régression de `parseXml` agrandit aussi les bornes censées la détecter. J'ai interrompu MT1 sur toute la suite après 688 s (un processus bloqué plus de 10 min) ; les fichiers ont été restaurés. | Prendre un travail de référence indépendant du produit (boucle de calcul, `JSON.parse`, empreinte). |
| LL3-3 | information | [V] La référence est bruitée et mesurée **après** le travail. Deux appels consécutifs dans un même test donnent 46,8 ms et 30,7 ms. À la charge 17,3, la dispersion va de 20,9 à 52,5 ms. [H] Si la charge retombe entre le travail et la mesure, le facteur est sous-estimé. Les marges observées (au moins 2,9 fois) rendent ce cas peu probable. La fiche écrit elle-même cette limite. | Mesurer la référence avant et après le travail, et garder le maximum. |
| LL3-4 | information | [V] Dans `-8`, le tas au refus atteint **223 Mo au repos** (pptx, valeur de 200 caractères) et 232 Mo sous MT1, pour une assertion à moins de 256 Mo : marge de 33 Mo. La fourchette de la fiche (115 à 196 Mo, M3-L-10) est dépassée. [H] Risque d'échec intermittent sans lien avec les bornes de temps. | Mettre la fourchette à jour ; élargir le plafond du processus enfant ou mesurer le pic autrement. |
| LL3-5 | information | [V] `checkMainType` s'applique aussi aux variantes **sans macros** `.xlsx`, `.xltx`, `.pptx`, `.potx` et `.ppsx`. Le compte rendu, lui, dit « six variantes OOXML ». Un paquet qui donne le type principal par un `Default` seul est désormais refusé (« type … (non déclaré) ») en `.xlsx` et en `.pptx`, alors qu'il reste accepté en `.docx` (E4b). Avant la relance, il était accepté partout. [H] C'est rare : Office et LibreOffice écrivent un `Override`. | Écrire la règle dans la fiche et la matrice, ou accepter un `Default` pour la partie principale (règle de l'OPC). |
| LL3-6 | mineur (rédaction) | [V] Les deux dialogues disent maintenant « le logiciel qui ouvre les documents produits pourrait le faire à l'ouverture des documents produits (à partir de ce modèle) » : « documents produits » est répété. | « … mais le logiciel qui les ouvre pourrait le faire à l'ouverture des documents produits ». |
| LL3-7 | information | [V] En `.xlsx`, une moitié isolée de paire devient U+FFFD (E1). En `.ods`, elle est retirée. La limite `.xlsx` de la matrice ne le dit pas. | Une phrase dans la limite `.xlsx`. |
| LL3-8 | information | [H] `sheetNameOf` ne couvre pas les autres règles d'Excel : un nom ne peut ni commencer ni finir par une apostrophe, et « History » est réservé. Non vérifié : pas d'Excel ici. Hors du périmètre de R1-L-1. | Recette Windows, ou règle ajoutée. |

## Mutations

Chaque fichier muté a été restauré et `git status -- src` était propre à chaque fois. Suite utilisée : la suite de L sans `-8` (`active-content`, `content-review`, `documents*`, `formats-*`, `imports`, `connectors-formats`), sauf quand une autre est indiquée.

| Mutation | Fichier | Résultat |
|---|---|---|
| ML0, témoin sans mutation | — | vert : 525 réussis, 3 ignorés |
| ML1 : `xmlSafeText` retiré du nom de feuille | `export-view.ts` | détectée (2 tests) |
| ML2 : type cherché dans tout `[Content_Types].xml` | `package.ts` | détectée (3) |
| ML3 : coupe sans protection de la paire | `export-view.ts` | détectée (2) |
| ML4 : dossier non créé (export sans anonymisation) | `service.ts` | détectée (1) |
| ML5 : `>=` au lieu de `>` | `export-view.ts` | détectée (1) |
| ML6 : appel de `checkExportCells` supprimé | `export-view.ts` | **non détectée** (LL3-1) |
| ML7 : contrôle du type retiré (XLSX) | `xlsx.ts` | détectée (3) |
| ML8 : nom de partie comparé en respectant la casse | `package.ts` | détectée (1) |
| ML9 : U+000B retiré au lieu d'être remplacé par une espace | `xml.ts` | détectée (3) |
| R19-7 : plan retiré du moteur DOCX, suite `-7` | `wordml.ts` | détectée par la borne relative : 20 299 ms contre 9 939 ms (charge 16,5) |
| R20-7 : plan retiré du moteur DrawingML, suite `-7` | `drawingml.ts` | détectée : 21 046 ms contre 9 195 ms (charge 15,5) |
| R22-7 : plan retiré du moteur ODF, suite `-7` | `odf.ts` | **non détectée** : `-7` ne compare que DOCX et PPTX |
| R19-8 : plan DOCX retiré, suite `-8` | `wordml.ts` | détectée (4 échecs) : 2 processus enfants à court de mémoire, « bombe de texte » 22 457 ms contre une borne ajustée de 12 899 ms, partie modifiée |
| R20-8 : plan DrawingML retiré, suite `-8` | `drawingml.ts` | détectée (2 enfants à court de mémoire) |
| R22-8 : plan ODF retiré, suite `-8` | `odf.ts` | détectée (2 enfants tués par le délai de 120 s, statut `null`) |
| MT1 : `parseXml` quadratique (essai de couplage) | `xml.ts` | voir LL3-2 |

**Bilan : 8 mutations détectées sur 9 pour les corrections (ML1 à ML9). Le retrait du plan est détecté pour les trois moteurs**, par `-7` (DOCX, PPTX) et par `-8` (DOCX, PPTX, ODT). Pour `-8`, la détection vient surtout du processus enfant (mémoire, délai), donc elle ne dépend pas de la charge.

## Vérité du compte rendu

- [V] **Fichiers** : les 25 fichiers du diff sont ceux annoncés, tous dans l'attribution de L (`src/backend/modules/documents/**`, `src/core/documents/**`, `src/core/formats/**`, `src/renderer/features/documents/**`, tests `formats*` et `documents*`, `tests/fixtures/formats/**` en ajout, `docs/formats/**`, fiche). Aucune migration, aucune dépendance nouvelle.
- [V] « Bornes … multipliées par le ralentissement mesuré » dans `formats-robustesse`, `-2` à `-8` et l'intégration : exact.
- [V] « Le retrait du plan du rendu reste détecté par -7 et -8 » : exact. Précision : l'ODF n'est couvert que par `-8`.
- [V] « Mutations rejouées … toutes détectées » : confirmé pour les familles que j'ai rejouées (ML1 à ML5, ML7, plan retiré dans `-8`).
- [H] « `npm run verify` sur `6d7f7aa` : 148 fichiers, 1 726 tests, e2e 69 » : non rejoué. C'est cohérent avec le journal de la coordination (cinq branches, `exit=0`, `documents-macros` compris).
- **Limites écrites** : la limite sur la référence (« suppose que la charge touche autant … ») est honnête. Ne sont pas écrits : LL3-1, LL3-4 (fourchette du tas périmée) et LL3-5.

## Verdict

**Levée.** Les constats R1-L-1 à R1-L-10 sont levés, preuves à l'appui. Les deux réserves sont levées :
- R1-L-1 : expat trouve 50 parties bien formées sur 50, avec quatre libellés piégés.
- R1-L-2 : la suite est verte à une charge de 15 à 18, et le retrait du plan est toujours détecté.

Les corrections sont couvertes par les mutations, à une exception près (ML6). La fusion se fait sans conflit, aucun chevauchement n'est trouvé, et le `verify` de la coordination sur les cinq branches se termine avec `exit=0`. Il reste deux points mineurs (LL3-1, LL3-6) et des informations (LL3-2 à LL3-5, LL3-7, LL3-8) à suivre. Aucun n'est bloquant.

## Suites données par la coordination (2026-09-29)

- **Intégration** : relance 2 de la mission 3 de L (`c48bcf0`) fusionnée sur `claude/cool-curie-c6snmd` par le commit
  qui publie cette vérification, avec K, M, N et G ; `npm run verify` sur l'assemblage des cinq branches (K, M, N, L, G) : vitest 1 806 tests réussis, 7 ignorés ; e2e 71 réussis, 1 ignoré ; sortie 0.
- **Suite de L** : LL3-1 (test du raccordement de `checkExportCells`), LL3-6 (texte des dialogues) ; informations
  LL3-2 (référence de temps indépendante du produit), LL3-3, LL3-4 (fourchette du tas, marge), LL3-5 (règle du
  `Default` à écrire ou à accepter), LL3-7, LL3-8 (recette Windows).
