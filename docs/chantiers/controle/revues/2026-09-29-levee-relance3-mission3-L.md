# Vérification ciblée de levée : relance 3 de la mission 3 du chantier L

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** J'ai travaillé en lecture seule sur le dépôt principal : ni commit, ni push, ni checkout, ni écriture ; seuls des `git fetch` ont été faits. `git status` du dépôt principal est vide au début et à la fin.

Le travail s'est fait dans le worktree jetable `$SP/lev5-L` (sur `03da945`, avec un lien vers `$SP/wt-ec25/node_modules`). À la fin, j'ai supprimé le lien, puis retiré le worktree (`git worktree remove --force`, puis `git worktree prune`). La cible `wt-ec25/node_modules` est intacte. J'ai aussi supprimé mes copies de travail : `$SP/lev5-L-copy`, `$SP/lev5-L-b` et `$SP/lev5-L-tmp`.

Les essais n'ont pas été versionnés. Leur copie, avec le script des mutations et celui des mesures, est dans `$SP/essais-mc5-L.test.ts.txt`.

Écriture hors de mon espace, à signaler : à 22:38Z, j'ai supprimé les dossiers `/tmp/bombe-*`. Il y en avait 286, pour 14 Mo ; les processus enfants de `formats-robustesse-8` les laissent derrière eux, quel que soit le passage qui les a lancés (voir LL4-5). Le `verify` de la coordination était terminé depuis 22:29:53Z. [H] Un passage de `-8` d'un autre relecteur, s'il tournait à cet instant précis, a pu en être gêné.

La charge a varié de 1,3 à 18,7 sur 4 cœurs, car d'autres relecteurs travaillaient en même temps.

**Têtes vérifiées**
- Chantier L (`origin/claude/chantier-l-formats`) : **`f070d49`** au début et à la fin. Commits non intégrés :
  - `7215a7e` (16:11:39Z) : accusé de réception, parent `09e08ea` ;
  - `21706c8` (16:19:13Z) : code, tests, matrice, fiche ;
  - `f070d49` (16:25:37Z) : compte rendu.
- Assemblage (`origin/claude/cool-curie-c6snmd`) : **`03da945`** au début, tête indiquée par la coordination.
  - Pendant la vérification, il est passé à **`421b544`** (22:20:47Z, décisions R-35 à R-37). Ce commit modifie 9 fichiers, tous de documentation de la coordination ; aucun n'appartient à L.
  - `git merge-tree --write-tree 421b544 origin/claude/chantier-l-formats` passe sans conflit.
  - Tête à la fin : `421b544`.
- Fusion à blanc : `03da945` + `git merge --no-edit origin/claude/chantier-l-formats` donne la fusion locale `abcfb2e`, **sans conflit**. Elle touche 12 fichiers (+157 −32).
- Assemblage d'essai de la coordination : `wt-mc5` `0261250` (22:17:33Z). Il contient L `f070d49`, G `5119883`, K, M et N.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `node scripts/controle/check-overlaps.mjs --chantier L` | lev5-L | Sortie 0. Assemblage lu par le script : `421b544`. Bloquants nouveaux 0, déjà connus 0, à examiner 0, informations 0. Note : « L : `f070d49`, base commune `09e08ea`, 3 commit(s) non intégré(s) ». **« Verdict : aucun chevauchement trouvé »**. |
| `npm run typecheck` | lev5-L, avant l'ajout des essais | Sortie 0. |
| `npm run formats:matrice` | lev5-L | 10 tests réussis, sortie 0. `MATRICE.md` a été réécrite (22:24:03Z) et `git status` est resté vide : **la matrice versionnée est identique à sa régénération**. |
| `npx vitest run` sur les 37 fichiers ciblés de L : `active-content`, `content-review`, `documents*`, `formats-*` dont `-8`, `imports`, `xlsx-sheet`, `files`, et en intégration `documents*`, `formats-*`, `imports`, `connectors`, `connectors-formats` | lev5-L, charge de 9,3 à 16,7 | **37 fichiers réussis ; 632 tests réussis, 3 ignorés (635)**, 164,6 s. Revue précédente : 630 tests ; les 2 nouveaux sont LL3-1 et LL3-5. |
| **Stabilité** : `formats-robustesse` (unitaire et intégration), `-2`, `-3`, `-5`, `-6`, `-7`, `-8`, en **3 passages** | lev5-L, charge de 5,7 à 7,6 | **3 passages sur 3 verts : 125 tests réussis sur 125 à chaque fois** (64,1 s, 62,5 s et 61,3 s). Durée du test `-8` « pptx, 20 caractères » : 12,0 s, 11,2 s et 10,3 s, lancement du processus compris. |
| Copie instrumentée du premier bloc de `-8` (temps, borne, tas) | lev5-L | **Charge de 5,8 à 7,0** : refus en 2 633 à 10 301 ms, pour des bornes de 15 000 à 30 614 ms ; tas de 113 à 221 Mo.<br>**Charge de 1,3 à 1,4** : refus en 2 003 à 6 343 ms, pour des bornes de 15 000 à 24 173 ms ; tas de 114 à 220 Mo. |
| Bombes seules, plafond 256 puis 384 Mo, 3 fois (pptx 20, pptx 200, odt 20) | paquet construit depuis lev5-L | **Charge de 9,1 à 13,2** :<br>– pptx 20 : **9 048 à 13 683 ms** ;<br>– odt 20 : 6 751 à 11 330 ms ;<br>– pptx 200 : 2 372 à 3 871 ms ;<br>– tas **jusqu'à 234 Mo** ;<br>– aucune différence de temps nette entre 256 et 384. |
| Mesures de `referenceMs()` : E3 (15 mesures) et E3b (15 mesures) | lev5-L | Charge 12,8 : **12,2 à 15,8 ms**. Charge 8,1 : 12,3 à 23,6 ms (médiane 13,4). Charge 1,4 : 12,2 à 24,2 ms (médiane 13,3). Valeur nominale du code : 14. |
| Bombes avec et sans plan, plafond 4 096 Mo (`maxRSS` ajouté) | copie `lev5-L-copy` | **Avec le plan** : tas au refus de 230 à 524 Mo ; RSS de 518 à 837 Mo.<br>**Sans le plan** :<br>– DOCX 200 : tas 836 Mo, RSS 969 Mo ;<br>– DOCX 20 : tas 791 Mo, RSS 1 198 Mo ;<br>– PPTX 20 : tas 976 Mo, RSS 1 114 Mo ;<br>– **PPTX 200 : tas 530 Mo, RSS 670 Mo** ;<br>– ODT : plus de 300 s, arrêté.<br>**PPTX 200 sans le plan, plafond 384** : refusé en 4 130 ms, **tas 336 Mo** (sous 384). Au plafond 256 : manque de mémoire. |
| Mes essais `zz-lev5-l` : E1 (×3), E2 (a à h, 10 cas), E3, E3b, E5 | lev5-L | **16 tests réussis.** |
| Mutations (`lev5L/mutations.py`) | lev5-L | Voir « Mutations ». `git status -- src tests/fixtures tests/unit/formats-robustesse-8.test.ts` propre après chaque mutation (19 fois sur 19, plus 6 contre mes essais). |
| Journal de la coordination `$SP/mc5-verify.log` (terminé à 22:29:53Z) | `wt-mc5` `0261250` (cinq branches) | **`exit=0`**. Frontières conformes. `--statique` : 0 bloquant, 5 informations (CH-33, CH-08, hors L). Vitest : **155 fichiers réussis, 1 ignoré ; 1 840 tests réussis, 7 ignorés**, 164,1 s. E2E : **72 réussis, 1 ignoré**, 8,9 min. Sont verts `documents-export-vues`, `documents-macros`, `documents` (×3), `documents-exemple` et `formats`. |

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LL3-1 | **levé** | [V] `exportView` appelle `checkExportCells(rows.length, header.length, exportViewLimits.maxCells)`. Un test d'API abaisse la borne : l'export est refusé et rien n'est écrit ; à la limite exacte, le fichier est écrit.<br>**E1** : les formats `.csv`, `.xlsx` et `.ods`, avec 12 cellules, sont refusés (VALIDATION, « la vue compte 12 cellules (3 lignes × 3 colonnes), au-delà de 11 ») et le dossier cible reste vide. Avec une borne de 12, l'export est fait.<br>**ML6a** (appel retiré), **ML6b** (appel sans la borne de l'API) et **ML6c** (contrôle déplacé après l'écriture) sont **détectées**. |
| LL3-2 | **levé** en la forme ; voir LL4-1 | [V] `timing.ts` n'importe plus rien : le travail de référence est une boucle d'empreinte FNV-1a de 10 000 000 de tours. Une régression du produit ne peut donc plus agrandir la borne ; E3 le vérifie (aucun `import`). Mais cette référence ne suit pas le ralentissement du travail mesuré sous charge : voir LL4-1. |
| LL3-3 | **levé** | [V] `scaledBound` garde le maximum entre la référence d'avant, mesurée au chargement puis à l'assertion précédente, et celle d'après. E3 : `scaledBound(1000)` successifs = 1000, 1318, 1318, 1084, 1084. Une pointe est donc reportée sur l'assertion suivante, ce qui ne peut qu'élargir la borne de celle-ci. |
| LL3-4 | **levé** (fourchette et plafond) ; voir LL4-2 et LL4-3 | [V] Le plafond du processus enfant passe à 384 Mo. La fiche cite 223 Mo au repos et 232 Mo sous mutation ; j'ai relevé jusqu'à 234 Mo (pptx 200). La marge est d'environ 150 Mo, et aucun dépassement n'a été vu sur les passages de `-8` (3 de stabilité, 2 instrumentés, 1 témoin). Effets de bord : LL4-2 et LL4-3. |
| LL3-5 | **levé** | [V] `overrideType` suit la règle de l'OPC : l'`Override` de la partie, sinon le premier `Default` de l'extension. La règle est écrite dans la matrice et dans la fiche.<br>**E2**, 10 cas :<br>– `.pptm`, `.docm` et `.xlsm` dont le type à macros vient d'un `Default` : acceptés ;<br>– `.pptx` avec un `Default` sans macros : accepté ;<br>– `.pptx` avec un `Default` `application/xml` : refusé, avec « (application/xml) ne correspond pas » ;<br>– `.xlsx` avec un `Default` à macros : refusé ;<br>– `Extension="XML"` en majuscules : accepté ;<br>– `Override` sans macros avec un `Default` à macros, avant ou après : refusé, l'`Override` fait foi ;<br>– deux `Default` : le premier fait foi ;<br>– les 3 vrais fichiers à macros du corpus restent acceptés.<br>ML10 et ML11 sont détectées ; ML12 et ML13 ne le sont pas (LL4-4). |
| LL3-6 | **levé** | [V] `TemplateView.tsx:499` et `TemplatesPage.tsx:175` : « … mais le logiciel qui les ouvre pourrait le faire à l'ouverture des documents produits … ». Plus aucun « qui ouvre les documents produits » (E5). |
| LL3-7 | **levé** | [V] `views.ts`, limite `.xlsx` : « une moitié isolée de paire de substitution devient le caractère de remplacement U+FFFD ». La phrase figure dans la matrice (ligne 252), régénérée à l'identique. |
| LL3-8 | hors relance (recette Windows) | [V] La fiche le range dans ses limites (« LL3-8 … : recette Windows »). |
| L-7 | **statut à jour** | [V] La fiche indique « Statut : répondue » et « réalisé par le chantier K (précision RC-03 : lecture, portée projet) ». Dans l'assemblage : `src/core/access/catalog.ts:243`, `'documents.exportView': r('Exporter une vue en classeur', 'documents', project())`. |

## Nouveaux constats (identifiants LL4-1…)

Étiquettes : [V] fait vérifié, [H] hypothèse, [P] proposition.

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LL4-1 | réserve (stabilité) | [V] La nouvelle référence FNV ne suit pas le ralentissement du travail mesuré. Sa médiane vaut 13,3 ms à la charge 1,4 et 12,7 ms à la charge 12,8 : le facteur reste d'environ 1, et au plus 1,13 à cette charge. Pendant ce temps, la bombe `-8` « pptx, 20 caractères » passe de **6,3 s** (charge 1,3) à **9,0 à 13,7 s** (charge 9 à 13), pour une borne de 15 000 ms à peine ajustée.<br>La marge tombe donc à **1,1 à 1,2 fois** au pire relevé (13 683 ms contre 15 000 à 16 900 ms). MS8 (+8 s) fait d'ailleurs échouer ce cas à la charge 4,0 (17 065 ms contre 15 000). La référence FNV, courte et sans allocation, mesure la vitesse du processeur, pas l'encombrement de la machine.<br>La fiche a retiré la limite « la mesure de référence suppose que la charge touche autant la référence que le travail mesuré », qui est pourtant plus vraie que jamais. Trois passages sur trois restent verts à une charge de 5,7 à 7,6.<br>[H] Sous la charge du `verify` de la coordination (15 à 18), un échec intermittent de `-8` est possible. | Mesurer la référence dans le processus enfant, autour du travail, avec une référence qui alloue comme le produit (par exemple `JSON.parse` d'une grosse structure générée). Ou porter la borne nominale des bombes « 20 caractères » à 30 s. Et remettre la limite dans la fiche. |
| LL4-2 | mineur | [V] Avec le plafond de 384 Mo, **R20-8** (plan DrawingML retiré) ne fait plus échouer que « pptx 20 ». « pptx 200 » passe : refus en 4 130 ms, tas de 336 Mo ; il manquait de mémoire à 256 Mo.<br>L'affirmation de la fiche et de l'en-tête de `-8`, « sans le plan, le rendu dépasse 880 Mo », n'est pas vraie pour ce cas : au plafond de 4 096 Mo, sans le plan, pptx 200 finit à 530 Mo de tas et 670 Mo de RSS.<br>De plus, le tas « au refus » dépend du plafond : avec le plan, il va de 230 à 524 Mo au plafond de 4 096 Mo. Il reflète le moment du ramasse-miettes plus que l'effet du plan.<br>Le retrait du plan reste détecté pour les trois moteurs : R19 et R20 par `-7` et `-8`, R22 par `-8`. | Corriger la phrase (« jusqu'à 1,2 Go de RSS selon le cas ; le texte PPTX reste sous 384 Mo »). Garder 256 Mo pour les cas où la marge le permet (texte) ou mesurer le pic autrement. |
| LL4-3 | information | [V] Sensibilité des essais `-8` à une régression mesurée par mutation :<br>– **MS20** (+20 s une fois par processus) : détectée, 6 cas sur 6 ;<br>– **MS8** (+8 s) : détectée par pptx 20 seul ;<br>– **MF200** (200 Mo gardés sur le tas) : détectée (manque de mémoire, tas de 384) ;<br>– **MF100** (100 Mo gardés) : **non détectée**. [H] Au plafond de 256 Mo, elle l'aurait été pour la plupart des cas (tas de 113 à 234 + 100).<br>C'est le prix du plafond relevé (LL3-4), proposé par la revue précédente. | Rien à exiger ; à garder en tête si le tas est de nouveau une preuve. |
| LL4-4 | mineur (tests) | [V] **ML12** (dernier `Default` gardé au lieu du premier) et **ML13** (extension du `Default` comparée en respectant la casse, alors que l'OPC l'ignore) ne sont **pas détectées** par les tests de L (527 réussis). Mes cas E2d (`Extension="XML"`) et E2g (deux `Default`) les détectent. | Ajouter le cas `Extension="XML"` au test LL3-5. |
| LL4-5 | mineur | [V] Les processus enfants de `-8` créent `bombe-*` dans le dossier temporaire du système (`mkdtempSync`) et ne le suppriment jamais. J'en ai compté 286 (14 Mo) à 22:33Z, puis 48 de nouveau à 23:19Z. C'est antérieur à cette relance (M2R6-L-5). | `rmSync(d, { recursive: true })` en fin de processus enfant, ou `TMPDIR` pointé sur le dossier du test. |
| LL4-6 | information | [V] La limite commune « Type d'un paquet OOXML … » passe par `METADATA_LIMITS`. Elle figure donc aussi dans les sections des formats ODF de la matrice (`.odt`, `.ott`, `.fodt`, `.odp` …), où elle ne s'applique pas. Le libellé « OOXML » lève l'ambiguïté ; `METADATA_LIMITS` mêlait déjà OOXML et ODF. | Facultatif : la déplacer dans les limites des seuls formats OOXML. |

## Mutations

Suites utilisées :
- pour ML0 à ML13 : la suite de L sans `-8` (`active-content`, `content-review`, `documents*`, `formats-*`, `imports`, `connectors-formats`) ;
- pour R19-7 et R20-7 : `-7` ;
- pour le reste : `-8`.

Chaque fichier muté a été restauré, et `git status` était propre après chaque mutation.

| Mutation | Fichier | Résultat |
|---|---|---|
| ML0 : témoin, sans mutation | — | vert : 527 réussis, 3 ignorés |
| ML6a : appel de `checkExportCells` retiré d'`exportView` (LL3-1) | `export-view.ts` | **détectée** (1 test ; 3 cas de E1) |
| ML6b : appel sans la borne de l'API (LL3-1) | `export-view.ts` | détectée (1) |
| ML6c : contrôle déplacé après l'écriture (LL3-1) | `export-view.ts` | détectée (1 : fichier écrit) |
| ML10 : `Default` ignoré (LL3-5) | `package.ts` | détectée (2 ; 7 cas de E2) |
| ML11 : `Default` rendu dès qu'il est rencontré, avant l'`Override` (LL3-5) | `package.ts` | détectée (142) |
| ML12 : dernier `Default` gardé (LL3-5) | `package.ts` | **non détectée** ; détectée par E2g (LL4-4) |
| ML13 : extension du `Default` comparée en respectant la casse (LL3-5) | `package.ts` | **non détectée** ; détectée par E2d (LL4-4) |
| R7-0 : témoin `-7` | — | vert : 17 réussis |
| R19-7 : plan DOCX retiré, `-7` | `wordml.ts` | détectée : 25 240 ms pour une borne relative de 15 396 ms |
| R20-7 : plan DrawingML retiré, `-7` | `drawingml.ts` | détectée : 17 513 ms pour une borne relative de 7 779 ms |
| R8-0 : témoin `-8` | — | vert : 12 réussis |
| R19-8 : plan DOCX retiré, `-8` | `wordml.ts` | détectée (4) : un processus enfant à court de mémoire, bombe de texte en 30 180 ms (borne 5 000 ms), partie modifiée |
| R20-8 : plan DrawingML retiré, `-8` | `drawingml.ts` | détectée (1 : pptx 20 à court de mémoire) ; **pptx 200 passe** (LL4-2) |
| R22-8 : plan ODF retiré, `-8` | `odf.ts` | détectée (2 : processus enfants arrêtés au délai de 120 s) |
| MS20 : plan ralenti de 20 s | `wordml.ts` (`planRender`) | détectée (6) : 22 428 à 27 210 ms, pour des bornes de 15 000 à 17 596 ms |
| MS8 : plan ralenti de 8 s | `wordml.ts` | détectée (1) : pptx 20 en 17 065 ms, borne 15 000 ms |
| MF100 : 100 Mo gardés sur le tas | `wordml.ts` | **non détectée** (LL4-3) |
| MF200 : 200 Mo gardés sur le tas | `wordml.ts` | détectée (3 : manque de mémoire, tas de 384) |

**Bilan.**
- Corrections de la relance (ML6a à ML13) : **5 mutations sur 7** sont détectées par les tests de L, et 7 sur 7 avec mes essais.
- Robustesse de `-7` et `-8` : **8 mutations sur 9** sont détectées.
- Le retrait du plan reste détecté pour les trois moteurs.
- `checkExportCells` est réellement appelé par `exportView`, preuve à l'appui (ML6a à ML6c).

## Vérité du compte rendu

- [V] **Fichiers** : les 12 fichiers du diff sont ceux annoncés. Ils sont tous dans l'attribution de L : `src/backend/modules/documents/**`, `src/core/formats/**` (`FMT.declarations`), `src/renderer/features/documents/**`, `docs/formats/**` et `tests/fixtures/formats/**` (`FMT.matrice`), les tests `formats*` et la fiche. Aucune migration, aucune dépendance nouvelle.
- [V] « LL3-1 … essai d'API avec la borne abaissée : refus, rien d'écrit ; témoin à la limite exacte : écrit » : exact.
- [V] « LL3-2, LL3-3 … indépendant du produit … maximum gardé » : exact dans le code. L'effet attendu, suivre la charge, n'est pas obtenu (LL4-1).
- [V] « LL3-4 … tas observé jusqu'à 232 Mo » : j'ai relevé 234 Mo. « Sans le plan, plus de 880 Mo » est **inexact pour PPTX 200** (530 Mo de tas, et 336 Mo au plafond de 384) : voir LL4-2.
- [V] « LL3-5 … LL3-7, L-7 » : exacts.
- [V] « Mutations rejouées : ML6, règle du `Default` retirée, plan retiré (`-7` et `-8` avec la nouvelle référence) : toutes détectées » : confirmé (ML6a, ML6b, ML10, R19-7, R20-7, R19-8, R20-8, R22-8). R20-8 n'est plus détectée que par un seul cas.
- [V] **Horodatages** : la livraison a été tirée à 16:11:00Z. L'accusé `7215a7e` suit à 16:11:39Z, avec pour parent `09e08ea` (avance rapide, sans commit de fusion). Viennent ensuite `21706c8` à 16:19:13Z, puis le compte rendu `f070d49` à 16:25:37Z. La fiche est cohérente avec ces heures.
- [H] « `npm run verify` sur `21706c8` : 153 fichiers, 1 810 tests (7 ignorés), 71 e2e » : non rejoué. C'est cohérent avec le journal de la coordination sur les cinq branches (`exit=0`, 1 840 tests, 72 e2e).
- **Limites écrites** : LL3-8 et la conversion LibreOffice y figurent. La limite sur la référence de temps a disparu (LL4-1), et LL4-2 n'est pas écrit.

## Verdict

**Levée sous réserves.**
- LL3-1 à LL3-7 sont levés, et L-7 est à jour dans la fiche.
- `checkExportCells` est bien appelé par `exportView`, preuve à l'appui (ML6a à ML6c).
- La matrice versionnée est identique à sa régénération.
- Les tests de performance et de mémoire sont verts en trois passages sur trois, et le retrait du plan reste détecté pour les trois moteurs.
- La fusion se fait sans conflit, aucun chevauchement n'est trouvé, et le `verify` de la coordination sur les cinq branches se termine par `exit=0`.

Il reste une réserve, **LL4-1** : la nouvelle référence de temps ne suit pas la charge, et la marge de la bombe « pptx 20 » descend à 1,1 à 1,2 fois à la charge 13. Il reste aussi des points mineurs (LL4-2, LL4-4, LL4-5) et des informations (LL4-3, LL4-6). Aucun n'empêche l'intégration.

## Suites données par la coordination (2026-09-29)

- **Intégration** : relance 3 de L (`f070d49`) fusionnée sur `claude/cool-curie-c6snmd` par le commit qui publie cette
  vérification, avec K, M, N et G ; `npm run verify` sur l’assemblage final (cinq branches, libellés du journal, version 0.7.0) : vitest 1 840 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; e2e 72 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0. Matrice versionnée identique à sa régénération.
- **Relance suivante** : **LL4-1** (réserve : référence de temps qui suit la charge, par exemple mesurée dans le
  processus enfant avec un travail qui alloue comme le produit, ou borne nominale des bombes « 20 caractères » portée à
  30 s ; limite remise dans la fiche) ; LL4-2 (phrase « plus de 880 Mo » corrigée), LL4-4 (cas `Extension="XML"` et
  deux `Default` dans le test LL3-5), LL4-5 (dossiers `bombe-*` supprimés par les processus enfants). LL4-3, LL4-6 :
  information. LL3-8 et la conservation des noms `_pos.…` par Excel : recette Windows du propriétaire (0.7.0).
