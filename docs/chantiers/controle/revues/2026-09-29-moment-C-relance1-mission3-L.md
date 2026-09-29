# Revue du moment C : relance 1 de la mission 3 du chantier L

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** Relecture en lecture seule : je n'ai fait ni commit, ni push, ni checkout, ni écriture dans le dépôt principal (`git status` vide au début et à la fin ; seuls deux `git fetch`). J'ai travaillé dans le worktree jetable `scratchpad/rev-L`, retiré à la fin (`git worktree remove --force`, puis `prune`). Le lien `node_modules` a été retiré avant, et la cible `wt-ec25/node_modules` est intacte.

**Têtes vérifiées**
- Chantier L (`origin/claude/chantier-l-formats`) : **`deaadb4`** au début et à la fin. Commits `b558e6b` (accusé, un seul parent `1637dce`), `abfded1` (code et tests, 11:43Z), `deaadb4` (compte rendu, 11:49Z).
- Assemblage (`origin/claude/cool-curie-c6snmd`) : **`28b9a00`** au début et à la fin. C'est `f18a215` plus un commit de documentation (« Suivi §13 »).
- Pendant la revue, M a avancé (`e2e16f3..f61ac10`). Cela ne concerne pas L.

**Fusions à blanc**
- `7d21f99` = `f18a215` + L : sans conflit, 28 fichiers.
- `git merge-tree` de L avec l'assemblage `28b9a00` : sans conflit.
- `git merge-tree` de L avec K `1c1948c`, M, N `dc6cd4b` et G `b4c367d` : sans conflit. Aucun fichier modifié par L n'est modifié par ces branches.
- Assemblage de la coordination `af58459` = `f18a215` + L `deaadb4` + G + M `aef8c42` + N + K : voir son journal ci-dessous.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `node scripts/controle/check-overlaps.mjs --chantier L` | `7d21f99` (assemblage `28b9a00`) | Sortie 0. Bloquants nouveaux 0, déjà connus 0, à examiner 0, informations 0. « aucun chevauchement trouvé ». Note du script : « L : base commune 1637dce, 3 commits non intégrés ». |
| `npm run formats:matrice` | `7d21f99` | 10 tests réussis. `git status` vide : **matrice régénérée identique**. |
| `npx vitest run` sur 36 fichiers ciblés : tests de L (`active-content`, `content-review`, `documents*`, `formats-*`, unitaires et intégration) et des utilisateurs de `xml.ts` (`imports`, `xlsx-sheet`, `connectors`, `connectors-formats`, `files`) | `7d21f99` | **36 fichiers réussis, 655 tests réussis, 3 ignorés (658)**, 62,4 s. Journal : `revue-r1l-vitest-cible.log`. |
| Mes essais E1 à E9 (4 fichiers jetables) | `7d21f99` | 23 + 1 + 1 + 1 tests exécutés. Résultats au tableau des constats. Journal : `revue-r1l-essais.log`. Copie : `scratchpad/essais-mc2-L.test.ts.txt`. |
| Analyse XML stricte par **expat 2.6.1** (Python) des parties produites par E1, E2 et E3 | parties extraites dans `scratchpad/revue-r1l-out/` | **152 parties : 150 bien formées, 2 mal formées.** Les deux sont `xl/workbook.xml` de l'export `.xlsx` d'une vue au libellé piégé (E1, E3) : « not well-formed (invalid token): line 2, column 178 ». Les 17 variantes de génération sont toutes bien formées : docx, docm, dotx, dotm, odt, ott, fodt, ods, fods, xlsx, xlsm, xltm, odp, fodp, pptx, pptm, potm. |
| 21 mutations et 1 témoin, par le script `revue-r1l-mutations.py` | `7d21f99` | **19 détectées sur 21.** Le témoin R0 (aucune mutation, même suite) est vert. `git status` de `src` vide après chaque mutation. Journaux : `revue-r1l-mut-R*.log`, `revue-r1l-mutations-final.out`. |
| `vitest formats-robustesse-7` et `-8`, sans mutation | `7d21f99`, charge moyenne ≈ 5 | 2 fichiers, 29 tests réussis. |
| `npm run typecheck` | `7d21f99`, essais retirés | Sortie 0. |
| Journal de la coordination `verify-mc-1215.log` (terminé, `exit=1`) | `af58459` (cinq branches) | Frontières conformes. `--statique` : 0 bloquant, 5 informations (CH-33 et CH-08, hors L). Vitest : **150 fichiers réussis, 1 ignoré (151) ; 1 751 tests réussis, 7 ignorés (1 758)**, 103,9 s. e2e : **69 réussis, 1 ignoré, 1 échec**, `meetings.spec.ts:17` (texte « aucun enregistrement audio ni transcription » absent). Les e2e de L passent : `document-active-content`, `documents-exemple`, `documents-export-vues`, `documents` (×3), `formats`. **[V]** L ne touche aucun fichier `meetings` ni `recordings`, alors que M modifie `src/backend/modules/recordings/**`. **[H]** L'échec vient de la branche M, pas de L. |

## Tableau des constats

Étiquettes : [V] fait vérifié, [H] hypothèse, [P] proposition.

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| R1-L-1 | **réserve** | **[V] Export `.xlsx` d'une vue : `xl/workbook.xml` mal formé quand le libellé de la vue contient un caractère interdit par XML 1.0.** `sheetNameOf` (`export-view.ts`, fichier de L) ne retire que `[ ] : * ? / \`. Le nom passe ensuite par `minimalWorkbook` (M, avec sa propre copie de `escapeXml`, sans filtre). `labelSchema` (`method.ts:37`, `trim().min(1).max(120)`) accepte U+0001 ou U+000B au milieu d'un libellé. **E1** : vue « `Vue\u000Bpiégée\u0001X` », l'export `.xlsx` est accepté. Le détecteur du chantier signale lui-même `workbook.xml` (`hasXml10ForbiddenChar` = true), et expat le refuse. Le test du chantier ne contrôle que `sheet1.xml`. Le `.ods` est correct (`el()` → `escapeXml`). **[H]** Excel répare ou refuse le fichier. | Appliquer la règle XML 1.0 dans `sheetNameOf` (fonction exportée de `xml.ts`, U+000B et U+000C en espace). Contrôler **chaque** partie de l'export `.xlsx`, avec un libellé piégé. |
| R1-L-2 | **réserve** | **[V] `formats-robustesse-8` garde une borne fixe de 15 s** (`expect(r.ms).toBeLessThan(15_000)`, ligne 93), c'est-à-dire la fragilité corrigée dans `-7`. Premier passage des mutations R1 à R4 : ces mutations ne touchent pas le chemin du refus par le plan. La suite échoue 4 fois sur 4 **sur cette seule borne** (tas sous 256 Mo respecté) : 22 213 ms (odt), puis 17 504, 18 570 et 16 014 ms (pptx), charge moyenne 11 à 15 sur 4 cœurs. Ces journaux ont été écrasés par le second passage ; les valeurs viennent de la sortie relevée pendant la revue. Le même test passe seul à une charge de 5, et la suite complète de la coordination est passée. D'autres bornes fixes de 1 à 10 s restent dans `formats-robustesse-2` à `-7` et dans `integration/formats-robustesse`. | Même méthode que `-7` : référence mesurée dans le même processus, ou marge nettement plus large. Revoir les autres bornes fixes. |
| R1-L-3 | mineur | **[V] Contournement de M3-L-5 par un fichier fabriqué.** Le contrôle cherche le type « macroEnabled » n'importe où dans `[Content_Types].xml` (`types.accepted.some(… includes)` dans docx.ts ; même règle dans xlsx.ts:190 et pptx.ts:100), et non dans l'`Override` de la partie principale. **E4b** : un `.docx`, `.xlsx` ou `.pptx` avec un `Override` macroEnabled pour une partie inexistante, renommé `.docm`, `.xlsm` ou `.pptm`, est accepté. Le fichier produit porte l'extension à macros avec le type principal sans macros (`wordprocessingml.document.main+xml`, etc.). | Lire le type de l'`Override` de la partie principale (`/word/document.xml`, `/xl/workbook.xml`, `/ppt/presentation.xml`). |
| R1-L-4 | mineur | **[V] La troncature à 32 767 peut couper une paire de substitution.** **E3** : 32 766 « a » suivis d'un émoji. En `.xlsx`, la cellule relue fait 32 767 caractères et se termine par U+FFFD. En `.ods`, la moitié isolée est retirée (32 766). Les deux fichiers restent bien formés et relisibles (`inspectFile` accepte). Les bornes exactes sont justes : 32 767 non raccourci, 32 768 raccourci, `truncated` = 2. | Reculer d'une unité si la coupe tombe après une moitié haute. |
| R1-L-5 | mineur (exactitude) | **[V] Limite de la matrice inexacte pour le `.xlsx`.** Le texte dit « Caractères interdits par XML 1.0 retirés, saut de ligne manuel (U+000B) écrit comme un saut de ligne » (`views.ts`, `MATRICE.md`). Or l'export `.xlsx` garde ces caractères en `_xHHHH_`. E1 : cellule relue `"début\u0000\u0001…\u000b\f…"`. La fiche, elle, le dit correctement. | Écrire la limite format par format. |
| R1-L-6 | mineur | **[V] M3-L-8 partiel.** Les deux dialogues d'import disent encore « mais le traitement de texte pourrait le faire » (`TemplatesPage.tsx:175`, `TemplateView.tsx:499`). Ils s'affichent aussi pour `.xlsm`, `.pptm`, `.fods` et `.fodp`. | « le logiciel qui ouvre les documents produits ». |
| R1-L-7 | information | **[V] Export d'un modèle vers un dossier absent (E6).** Avec anonymisation, le dossier est créé (`writeEntries` → `writeFileAtomic`). Sans anonymisation, l'export est refusé en `INTERNAL` (`writeFileSync` du temporaire). La phrase de la fiche « un dossier absent est créé … vaut pour … l'export d'un modèle » est donc inexacte dans ce second cas. Le `.part` et le `.tmp` voisins sont bien conservés dans les deux cas. | Même règle dans les deux cas, ou fiche précisée. |
| R1-L-8 | information | **[V] Affichages non testés.** Le nombre de cellules raccourcies (`ExportViewAction.tsx:37`) et l'information de macros (`DocumentView.tsx:369`) ne sont vérifiés que par l'API. Le e2e contrôle « Vue exportée : 2 ligne(s), 6 colonne(s) » sans troncature. | Un cas e2e ou un test de rendu. |
| R1-L-9 | information | **[V] Borne de 1 000 000 de cellules non essayée.** Limite déclarée par la fiche. Les mutations R12 et R13 ne sont pas détectées. La borne est contrôlée après le chargement des objets et le calcul de la table : elle protège l'écriture, pas le calcul. | Fonction pure de contrôle, testée à la limite. |
| R1-L-10 | information | **[V] À consigner par la coordination.** (1) Contrat `documents.ts` : `GenerationReport.notices?` et `truncated` dans le résultat de `documents.exportView` (additifs). Les variantes `.docm`, `.xlsm`, `.pptm` refusent désormais un type sans macros (plus strict). **[H]** Un modèle importé sous l'ancienne règle serait refusé à la génération. (2) Ligne `TECH.xml` (« modifications additives seulement ») : `escapeXml` change de comportement. C'est autorisé explicitement par LIV-20260929-1135-L, et les tests des utilisateurs (`imports`, `xlsx-sheet`, `connectors-formats`) passent. `hasXml10ForbiddenChar` n'est utilisé que par les tests. (3) `macroNotices` déduit l'information du texte français des remarques ; E5 montre que cela marche aussi pour l'ODF. | Journal des contrats et registre mis à jour à l'intégration. |

**Constats de la revue précédente**

| N° | État | Preuve |
|---|---|---|
| M3-L-1 | **levé** | [V] `writeEntries` passe par `ZipWriter.inMemory()` puis `writeFileAtomic` (`package.ts:254-262`). `.part` conservé pour xlsx et ods (test du chantier), pour la génération (test du chantier) et pour l'export d'un modèle (E6). Dossier absent créé pour l'export des vues. R1 et R2 détectées. Voir R1-L-7. |
| M3-L-2 | **partiellement levé** | [V] Cellules `.ods` et `.xlsx` bien formées (expat, E1 et E3) ; U+000B et U+000C deviennent `text:line-break` en ODS. Mais le `workbook.xml` de l'export `.xlsx` est mal formé si le libellé de la vue est piégé (R1-L-1). |
| M3-L-3 | **levé** | [V] 17 variantes de génération, toutes les parties bien formées selon expat, avec l'ensemble complet U+0000–U+001F (sauf tabulation et fins de ligne), U+FFFE, U+FFFF et les moitiés hautes et basses isolées (E2). Paires valides et émoji conservés dans les 9 formats contrôlés (E9). R3 à R8 détectées. |
| M3-L-4 | **levé** | [V] Troncature, `truncated` rendu et affiché, CSV entier (E3, R9 à R11 détectées). Borne de 1 000 000 présente. Restent R1-L-4 et R1-L-9. |
| M3-L-5 | **levé** pour un fichier renommé | [V] Test du chantier ; R14 à R16 détectées. Contournement par un fichier fabriqué : R1-L-3. |
| M3-L-6 | **levé** | [V] `portableFileName(label, 'Vue', 120)`. E7 : « CON » donne `CON_.xlsx` ; caractères de contrôle et `/:*?` remplacés. |
| M3-L-7 | **levé** | [V] Les cinq cas sont présents et testés : MU2 (R18 détectée), « dossier de l'espace » sans rien d'écrit, `.part`, caractères de contrôle, cellule de plus de 32 767. |
| M3-L-8 | **partiellement levé** | [V] 3 messages de `active-content.ts` changés (R21 détectée). Deux dialogues restent : R1-L-6. |
| M3-L-9 | **levé** | [V] Notice sur la génération et l'aperçu ; formats-macros testé (R17 détectée) ; ODF avec Basic vérifié (E5) ; aucune notice sans macros. |
| M3-L-10 | **levé** | [V] Fourchette élargie dans la fiche (115 à 196 Mo, 1,3 à 5,0 s). |
| Test sous charge `-7` | **levé** | [V] E8 : refus avec plan de 564 à 933 ms contre 6 596 à 7 785 ms pour la référence DOCX (8,3 à 13,5 fois plus rapide). PPTX : 596 à 720 ms contre 5 451 à 6 343 ms (7,6 à 9,9 fois). Sans plan (R19, R20), le refus prend 20 372 ms contre 7 531 ms, et 16 604 contre 6 047 ms : environ 2,7 fois plus lent, donc détecté par la borne relative. La preuve est robuste dans les deux sens. Reste R1-L-2 pour `-8`. |

## Mutations

Résultat : **19 détectées sur 21.** Le témoin R0 (sans mutation) est vert. R19 et R20 ont été jouées avec `formats-robustesse-7` seul ; les autres avec la suite de L, `formats-robustesse-8` exclu à cause de R1-L-2.

| Mutation | Fichier | Résultat |
|---|---|---|
| R1 `.part` voisin supprimé avant l'écriture | `package.ts` | détectée (`formats-mission3-relance1`, `documents-export-vues`) |
| R2 écriture directe sans création du dossier | `package.ts` | détectée |
| R3 filtre XML 1.0 retiré de `escapeXml` | `xml.ts` | détectée (test unitaire seulement : les moteurs filtrent par `xmlLineText`) |
| R4 U+000B et U+000C absents de la classe | `xml.ts` | détectée (unitaire et export) |
| R5 moitiés isolées non retirées | `xml.ts` | détectée (unitaire) |
| R6 `xmlLineText` retiré du moteur DOCX | `wordml.ts` | détectée |
| R7 `xmlLineText` retiré du moteur ODF | `odf.ts` | détectée |
| R8 `xmlLineText` retiré du moteur DrawingML | `drawingml.ts` | détectée |
| R9 troncature retirée | `export-view.ts` | détectée |
| R10 cellules raccourcies non comptées | `export-view.ts` | détectée |
| R11 troncature appliquée au CSV | `export-view.ts` | détectée |
| R12 borne de 1 000 000 multipliée par 1 000 | `export-view.ts` | **non détectée** (limite déclarée) |
| R13 `>=` au lieu de `>` | `export-view.ts` | **non détectée** |
| R14 XLSM accepte les types sans macros | `xlsx.ts` | détectée |
| R15 contrôle du type DOCM retiré | `docx.ts` | détectée |
| R16 PPTM accepte les types sans macros | `pptx.ts` | détectée |
| R17 information de macros retirée | `service.ts` | détectée (`formats-macros`) |
| R18 colonne de tri calculée non chargée (MU2) | `export-view.ts` | détectée |
| R19 plan retiré du moteur DOCX | `wordml.ts` | détectée par la borne relative de `-7` (20 372 ms contre 7 531 ms) |
| R20 plan retiré du moteur DrawingML | `drawingml.ts` | détectée par la borne relative de `-7` (16 604 ms contre 6 047 ms) |
| R21 ancien libellé « traitement de texte » | `active-content.ts` | détectée |

## Vérité du compte rendu

- [V] **Fichiers et commits** : les 28 fichiers annoncés correspondent au diff. Tous sont dans l'attribution de L (fiche, « Fichiers attribués »). Rien n'est touché dans `src/backend/util/**` (`files.ts`, `zip.ts` en lecture seule), dans les migrations, dans `src/core/imports/**` ni dans `connectors`, et aucun document de la coordination n'est modifié. Les horaires de la fiche (LIV reçu à 11:34Z, compte rendu à 11:49Z) sont cohérents avec les dates des commits et du déclencheur.
- [V] **Mutations annoncées « toutes détectées »** : confirmé pour les dix familles rejouées (R1, R3, R6 à R9, R14 à R18, R19 et R20).
- [V] **Tests annoncés** : présents et verts. Une seule phrase est inexacte : « export ODS et XLSX de même ». Pour le `.xlsx`, seul `sheet1.xml` est contrôlé, pas `workbook.xml` (R1-L-1).
- [V] « L'import XLSX n'emploie pas `escapeXml` : non touché » : exact (0 occurrence ; `imports.test.ts` vert).
- [V] **Limites écrites** : « borne de 1 000 000 non essayée » est exact (R12 et R13). Sont omises : R1-L-1, R1-L-2, R1-L-3, R1-L-4 et le reste de M3-L-8. Deux phrases sont inexactes : R1-L-5 (matrice) et R1-L-7 (dossier absent pour l'export d'un modèle).
- [H] `npm run verify` sur `abfded1` (1 664 tests, 66 e2e) : non rejoué. C'est cohérent avec l'assemblage de la coordination (1 758 tests avec les quatre autres branches).

## Verdict

**Intégrable sous réserves.** Aucun bloquant. M3-L-1, M3-L-3 à M3-L-7, M3-L-9, M3-L-10 et le test sous charge de `-7` sont levés, avec 19 mutations détectées sur 21. Deux réserves sont à traiter dans la relance suivante : R1-L-1 (`workbook.xml` mal formé si le libellé de la vue est piégé, donc M3-L-2 partiel) et R1-L-2 (borne fixe de 15 s de `formats-robustesse-8`, qui échoue sous charge). Mineurs : R1-L-3 à R1-L-6. L'échec e2e `meetings.spec.ts` de l'assemblage de la coordination ne relève pas de L ([V] aucun fichier touché ; [H] origine M).

## Suites données par la coordination (2026-09-29)

- **Intégration** : relance 1 de la mission 3 de L (`deaadb4`) fusionnée sur `claude/cool-curie-c6snmd` par le commit qui
  publie cette revue, avec K, M et G revus au même moment C, après `npm run verify` complet sur cet assemblage (sans N) :
  vitest 1 713 tests réussis, 7 ignorés ; e2e 68 réussis, 1 ignoré ; sortie 0.
- **Relance 2 de la mission 3** : R1-L-1 (réserve : règle XML 1.0 appliquée au nom de feuille dans `sheetNameOf`,
  chaque partie de l'export `.xlsx` contrôlée avec un libellé piégé), R1-L-2 (réserve : borne relative pour
  `formats-robustesse-8`, puis revue des autres bornes fixes), R1-L-3 à R1-L-6 (mineurs), R1-L-7 (même règle de
  dossier absent pour l'export d'un modèle, ou fiche précisée), R1-L-8, R1-L-9 (information : test de rendu, contrôle
  pur de la borne).
- **R1-L-10** : journal des contrats complété par la coordination (`GenerationReport.notices`, `truncated`, variantes à
  macros plus strictes) ; ligne `TECH.xml` : changement de `escapeXml` autorisé (LIV-20260929-1135-L), noté au
  registre. Hypothèse à vérifier par L : un modèle `.docm`, `.xlsm` ou `.pptm` importé sous l'ancienne règle et sans
  type principal à macros serait refusé à la génération : message clair demandé (aucun installateur diffusé ne porte
  ces variantes).
