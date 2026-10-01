# Vérification ciblée : correctifs de la coordination (moment C MC19)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-10-01**, de 14:22Z à 14:45Z environ.

**Méthode.** Lecture seule sur le dépôt principal : seules commandes lancées sur le dépôt : `git log`, `git show`, `git merge-base`, `git branch --contains`, `git grep`, `git worktree add`, puis `git worktree remove --force` et `git worktree prune` à la fin. Le dépôt principal est resté propre (`git status --short` vide, tête `3292034`). Travail dans un worktree jetable `$SP/rv20-COORD`, détaché sur **`b668adb`** (assemblage d'essai `mc21-essai` : `ecb9edb` + `coord-suites18` (`47b9d5e`, `1f4e9d4`) + `coord-vsdx2` (`78c288e`)), `node_modules` lié à `$SP/wt-ec25/node_modules`. Essais dans des fichiers non suivis du worktree, copiés dans `$SP/gen/mc21/essais-COORD.test.ts.txt`. Sorties dans `$SP/gen/mc21/coord/`. Pour les e2e, `HOME` et `XDG_*` pointaient vers `$SP/gen/mc21/coord/home`.

**Têtes vérifiées et périmètre**

| Groupe | Commits (auteur = commit) | Fichiers |
|---|---|---|
| Lecture XLSX bornée | `53b688e` (13:13:10Z, dans `3292034`), `5764a44` (13:27:03Z, partie `xlsx.ts`), `47b9d5e` (14:17:29Z) | `src/core/imports/xlsx.ts`, `src/core/imports/csv.ts` (champ `blankTail`), `tests/unit/xlsx-lignes-bornees.test.ts` |
| Presse-papiers | `5764a44` (test MC18-COORD-8), `1f4e9d4` (14:17:29Z) | `src/main/secret-clipboard.ts`, `tests/unit/secret-clipboard.test.ts` |
| Contrôle statique de `recordedAs` | `5764a44`, `ca10195` (13:50:46Z) | `tests/unit/session-recorded-as.test.ts` |
| Export `.vsdx` | `8c997e9` (13:25:28Z), `78c288e` (14:17:31Z) | `src/core/portfolio/dependency-graph.ts`, `src/backend/modules/portfolio/export-vsdx.ts`, `tests/unit/portfolio-dependency-graph.test.ts`, `tests/integration/portfolio-export-vsdx.test.ts` |

`git log --graph 3292034..b668adb` : `47b9d5e` a pour parent `ca10195`, `1f4e9d4` a pour parent `47b9d5e` (branche `coord-suites18`) ; `78c288e` a pour parent `8c997e9` (branche `coord-vsdx2`). Aucun de ces commits ne touche la documentation (`STATUS.md` décrit encore « classeur XLSX encore lu en entier » : MC19-M-4, déjà relevé).

## Commandes et résultats exacts

| # | Commande ou parcours | Résultat |
|---|---|---|
| 1 | `git show` des sept commits, lus en entier ; `xlsx.ts` (l. 172-335) et `secret-clipboard.ts` lus en entier à `b668adb` | voir points et constats |
| 2 | `env -u TZ npx vitest run --no-cache` sur `xlsx-lignes-bornees`, `xlsx-sheet`, `secret-clipboard`, `session-recorded-as`, `portfolio-dependency-graph` (unitaires) et `portfolio-export-vsdx` (intégration) (`coord/vitest-cible.log`, `vitest-cible-verbose.log`) | **6 fichiers, 44 tests réussis** : 8 + 13 + 13 + 1 + 4 + 5. Les trois tests d'un million de lignes durent 1 756, 1 327 et 1 039 ms en tout (construction de la chaîne comprise ; la lecture seule est contrôlée sous 1 500 ms) |
| 3 | Tests XLSX de R et M et voisins : `npx vitest run --no-cache` sur 24 fichiers (`connectors-formats`, `connectors-webdav`, `connectors` (intégration et unitaire), `connectors-mail`, `connectors-guards`, `documents-export-r41`, `documents-export-vues`, `formats-classeurs`, `formats-robustesse` (intégration et 8 unitaires), `imports-bornes-csv`, `imports` (intégration et unitaire), `xlsx-lignes-bornees`, `xlsx-sheet`, `csv`) (`coord/vitest-xlsx-RM.log`) | **24 fichiers, 410 tests réussis** |
| 4 | Essais `tests/unit/zz-rv-coord.test.ts` (non versionné ; `parseXml` observé par `vi.mock` pour récupérer le texte réellement analysé), `RV_OUT=… npx vitest run --no-cache` (`coord/essais.log`, `coord/essais/x1.json`) | **19 réussis** (détail : X1, E2 à E5 ci-dessous ; E6 ajouté ensuite, réussi) |
| 4a | — X1 : 3 000 feuilles aléatoires (graine fixe), toutes les bornes de 0 à n + 2, chaque feuille lue **deux fois** : telle quelle (coupe attendue) et avec `<!-- </sheetData> -->` juste après l'ouverture de `sheetData` (repli forcé, voir MC19-COORD-1). Préfixes `''`, `x`, `ss`, `_p`, `a.b` ; déclaration, BOM + déclaration, `<?xml-stylesheet …?>` seul, ou rien ; lignes auto-fermées (avec saut de ligne avant `/>`), vides, mises en forme, sans `r`, numéros sautés jusqu'à 40 ; valeurs `v`, `t="s"`, `is`, `f` seule ; problèmes (référence illisible, texte partagé introuvable) ; **commentaires, CDATA et instructions** contenant `<row`, `<v>`, `<is>`, `<f>` placés au hasard : avant `sheetData`, entre deux lignes, entre deux cellules, **dans un texte en ligne** (`<t>a<!-- … -->b</t>`, `<t>a<![CDATA[<row…>]]>b</t>`) ; commentaire avant `sheetData` qui contient `<sheetData><row/>` ; après `sheetData` : fusions, contrôles ancrés par `xdr:row`, `extLst` avec `xm:f`, commentaire avec `<row><v>` | **Résultat identique à la lecture complète tronquée** (enregistrements, problèmes, `truncated`, `blankTail` comparé à un oracle tenu par le générateur) dans tous les cas, sur les deux chemins. **36 548 lectures tronquées, toutes coupées** (0 repli) ; 1 300 avec `blankTail` vrai |
| 4b | Contrôle externe : `xmllint --noout` puis `xml.parsers.expat` (Python, espaces de noms) sur 800 textes coupés tirés au hasard, réellement passés à `parseXml` (`coord/essais/cut/`, `coord/essais/xmllint.log`) | **800 sur 800 bien formés** (xmllint : code 0, aucun message ; expat : 800 sur 800) ; 762 contiennent un commentaire, une section CDATA ou une instruction |
| 4c | — E2 : section qui **cite `</sheetData>`** dans `sheetData`, après la coupe : 5 lignes de valeurs, 5 lignes mises en forme, la section, 2 lignes de valeurs ; borne 5 | Pour le commentaire, la section CDATA et l'instruction : `truncated: true`, **`blankTail: true` alors que deux lignes de valeurs suivent** (MC19-COORD-1). E2b : la même section en tête de `sheetData` : **aucune coupe**, toute la feuille est analysée |
| 4d | — E3 : instruction `<?>` (sans cible), suivie de lignes vides puis de `<?pi x?>` et de 2 lignes de valeurs ; borne 3 | Lecture complète : 10 lignes, sans erreur. Bornée : 3 lignes, `truncated`, **`blankTail: true` à tort** (MC19-COORD-2) |
| 4e | — E4 : DTD à sous-ensemble interne et `DOCTYPE … SYSTEM` ; sections non refermées (`<!-- `, `<![CDATA[`, `<?pi `, `<!X `) avant la coupe, puis après la coupe sans valeur avant elles | **Repli** dans tous les cas (le texte analysé est le texte d'origine) et **même refus** que la lecture complète (« Déclaration de type de document non prise en charge », « Commentaire non terminé », etc.). Seule différence : section non refermée **après** la coupe et **précédée d'une valeur** : lecture bornée de 4 lignes, lecture complète refusée (texte rejeté jamais lu, déjà le cas depuis `b6eb29a` ; MC19-COORD-6) |
| 4f | — E5 : sens de `blankTail` après 4 lignes de valeurs et 26 lignes mises en forme ; chaque cas lu par la coupe et par le repli forcé | `v`, `x:v`, `<v/>`, `is`, `f` seule, `<f t="shared" si="0"/>` : **pas vide** ; cellules stylées, `xm:f` d'une extension après `sheetData`, `<v>` après `sheetData`, valeur dans un commentaire, dans une section CDATA, dans une instruction : **vide**. Coupe et repli d'accord, sauf `<v>` dans l'`extLst` d'une ligne (coupe : pas vide ; repli : vide ; sens prudent, MC19-COORD-6) |
| 4g | — E6 : cas restants | `sheetData` imbriqué : lecture complète 5 lignes, bornée « Balise fermante inattendue </worksheet> » ; `maxRows` `NaN` → 0 ligne, 1,5 → 1 ; élément `y:row` dans l'`extLst` d'une ligne : « Balise fermante inattendue </sheetData> » ; `sheetData` auto-fermé suivi de `xdr:row` : 0 ligne, sans erreur. MC18-XLSX-2 (2), (3) et MC19-M-8 inchangés |
| 5 | Mesures EC-58 : script du relecteur de M (`essais-M-ec58.ts.txt`, `readExchangeBytes`, classeur écrit par un processus puis lu par un autre, **un processus par cas**, pic `maxRSS`), repris avec 4 cas ajoutés, regroupé par `esbuild` (`coord/ec58-b668adb.jsonl`) | voir « Mesures » ci-dessous |
| 6 | Cas de 95 Ko avec `--max-old-space-size=1024` (`coord/heap1024-*.out`) | commentaire : **253 Mo, refus en 444 ms** (au lieu de l'arrêt du processus) ; `<!-- </sheetData> -->` : **processus arrêté** (sortie 134, mémoire épuisée) |
| 7 | Correctif proposé (MC19-COORD-1 et -2), essayé puis retiré par `git checkout --` (`coord/correctif-propose-xlsx.diff`, 5 lignes) : `xlsx-lignes-bornees`, `xlsx-sheet` et mes essais (avec `RV_FIX=1`, qui retire seulement les deux assertions « repli attendu ») ; mesures refaites | **40 tests sur 40** (21 versionnés, 19 essais : X1 identique sur les deux variantes, qui sont alors toutes deux coupées ; E2 et E3 : `blankTail` absent, juste). 45 Ko avec `<!-- </sheetData> -->` : **210 ms, 156 Mo** ; 95 Ko : **457 ms, 252 Mo** ; 1,1 M de lignes : 365 ms ; contrôles 10 002 lignes : lu (187 ms) |
| 8 | Essais du relecteur de R (`essais-R.test.ts.txt`, E1 à E6, MC18-R-1), rejoués à `b668adb` puis retirés (`coord/essais-R-reprise.jsonl`) | E1 (1,1 M lignes) 400 ms ; E3, E4 (contrôles), E5 : résultats identiques à ceux de la revue de R ; **E6 (200 000 lignes et un commentaire) : 208 ms**, au lieu de 1,1 s (analyse complète, MC19-R-8) : la feuille est maintenant coupée. E5 (4 000 lignes, mise en forme jusqu'à 20 000) : toujours refusé avec le même message (MC19-R-1, côté R) |
| 9 | `npx vitest run` à vide de `tests/integration/portfolio-export-vsdx.test.ts` avec le rapporteur des preuves de formats (`tests/fixtures/formats/proof-reporter.mjs`, `coord/preuves-vsdx.json`) | Le test « portefeuille : … relu par le lecteur vsdx (formats:vsdx:export) » est rapporté `passed`, mode `run`, `fails: false` : marque **reconnue** comme preuve. `pieces.ts` ne déclare pas encore l'opération `export` de `vsdx` ; `MATRICE.md:111` : « à faire (cible F2) » |
| 10 | Essais `tests/unit/zz-rv-coord-2.test.ts` (non versionné) : C1a, C1b, C2, C3, C4, C5 (presse-papiers), V1 (libellés `.vsdx`) (`coord/essais-2.log`) | **7 réussis** ; détail dans les points et MC19-COORD-8, -9 |
| 11 | `python3 coord/mut-xlsx.py` (8 mutations), `python3 coord/mut-autres.py` (13 mutations), mutation CM5 à la main (`coord/mut-*.log`, `mut-*.json`) | voir « Mutations » ; `git diff --quiet` vrai après chacune |
| 12 | `npm run typecheck` (fichiers d'essai retirés le temps du typage) (`coord/typecheck.log`) | code 0 |
| 13 | `df -h /` (18 Go libres) ; `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/portfolio-export-vsdx.spec.ts tests/e2e/connectors.spec.ts tests/e2e/imports-refus.spec.ts` (`coord/e2e.log`) | **5 e2e réussis** : tableur d'échange ; classeur XLSX (EC-30) ; aperçu refusé (octets nuls) ; CSV de plus de 5 000 lignes refusé ; graphe exporté en `.vsdx` depuis un projet et depuis le portefeuille. `dist/`, `out/`, `test-results/` supprimés ensuite |
| — | `npm run verify`, `check-overlaps` | Non lancés (consigne) |

### Mesures (classeur des connecteurs, `readExchangeBytes`, un processus par cas, `b668adb`)

| Cas | Taille | Durée | Pic RSS | Résultat | Revue de M à `ecb9edb` |
|---|---|---|---|---|---|
| 10 002 lignes ; 10 003 lignes | 77,5 Ko | 134 ; 100 ms | 116 ; 104 Mo | lu (10 001) ; refusé | identique |
| 5 000 000 de `<row/>` ; 10 600 000 | 45,8 ; 94,7 Ko | 226 ; 461 ms | 154 ; 253 Mo | refusés | identique |
| 1 100 000 lignes d'un nombre | 8,3 Mo | 381 ms | 279 Mo | refusé | 639 ms, 277 Mo |
| **5 M `<row/>` + `<!-- c -->`** (MC19-M-1, 45 Ko) | 45 796 o | **235 ms** | **156 Mo** | refusé, **coupé** | **6 251 ms, 1 081 Mo** |
| 5 M `<row/>` + `<?mso-application …?>` | 45 818 o | 243 ms | 149 Mo | refusé, coupé | 5 280 ms, 1 072 Mo |
| **10,6 M `<row/>` + `<!-- c -->`** (MC19-M-1, 95 Ko) | 94 742 o | **444 ms** | **254 Mo** | refusé, coupé ; tas de 1 Go : 253 Mo | **7 804 ms, 2 289 Mo ; tas de 1 Go : arrêt** |
| **1,1 M lignes + un commentaire** après `sheetData` | 8,3 Mo | **338 ms** | **279 Mo** | refusé, coupé | **7 662 ms, 1 739 Mo** |
| 5 M `<row/>` + `<![CDATA[x]]>` | 45 802 o | 216 ms | 151 Mo | refusé, coupé | — |
| 1,1 M lignes, un commentaire toutes les ~100 lignes | 8,4 Mo | 351 ms | 278 Mo | refusé, coupé | — |
| **5 M `<row/>` + `<!-- </sheetData> -->`** | 45 800 o | **3 239 ms** | **1 089 Mo** | refusé **après analyse complète** | — |
| **10,6 M `<row/>` + `<!-- </sheetData> -->`** | 94 746 o | **6 501 ms** | **2 329 Mo** | idem ; **tas de 1 Go : processus arrêté** | — |
| Classeur « Excel », 300 contrôles : 10 002 ; 10 003 lignes | 121 Ko | 191 ; 193 ms | 133 ; 131 Mo | lu (10 001) ; refusé | identique |
| 100 lignes remplies, mise en forme jusqu'à 20 000 | 158 Ko | 107 ms | 105 Mo | refusé (MC19-M-5, `blankTail` non employé par M) | identique |
| 2 600 lignes, trois `y:row` d'extension par ligne | 25 Ko | 37 ms | 82 Mo | « n'est pas un classeur XLSX lisible » (MC19-M-8) | identique |

## Points de la relance

### Groupe 1 : lecture XLSX bornée

| Point | État | Preuve |
|---|---|---|
| MC18-XLSX-1 (`53b688e`) : seules les lignes de `sheetData` comptent | **fait** | [V code] `xlsx.ts:224-228` : comptage entre l'ouverture et la fin de `sheetData`. [V] Test versionné (30 lignes + 50 ancrages, bornes 29 à 100) ; mutation XM8 (garde retirée) détectée. [V] X1 : ancrages `xdr:row` après `sheetData` dans 40 % des feuilles, résultat identique. [V] Mesures : classeur « Excel » à 300 contrôles lu à 10 002 lignes, refusé à 10 003, jamais « illisible » ; essais de R (E4, jusqu'à 12 000 contrôles) inchangés. `sheetData` auto-fermé : aucune coupe, aucune erreur (E6) |
| MC18-XLSX-2 (1) (`5764a44`) : `<?xml-stylesheet` jamais pris pour la déclaration | **fait** | [V] `xlsx.ts:221` `<\?xml\s` ; test versionné ; X1 (variante `<?xml-stylesheet …?>` seule en tête). Depuis `47b9d5e`, toute instruction est sautée : la reconnaissance de la déclaration ne sert plus qu'à fixer `start` |
| MC18-XLSX-2 (2) et (3) (imbrication, `maxRows` hors domaine) | **non fait** (non annoncé) | [V] E6 : inchangés. Les suites de la coordination ne promettaient que (1). Fichiers fabriqués, appelants à borne entière |
| MC18-XLSX-3 (`5764a44`) : plus de copie de la feuille | **fait** | [V code] `xlsx.ts:218-237` : recherches par positions (`exec` ancré, `indexOf`, `tags` à partir d'un indice) ; seule copie : le texte coupé lui-même (`xml.slice(0, m.index)`) |
| MC19-M-1 (`47b9d5e`) : commentaires, CDATA et instructions sautés au lieu de faire renoncer à la coupe | **fait en partie** | [V] Mesures : 45 Ko avec commentaire **235 ms et 156 Mo** au lieu de 6 251 ms et 1 081 Mo ; 95 Ko **444 ms et 254 Mo** au lieu de 7 804 ms et 2 289 Mo, et plus d'arrêt avec un tas de 1 Go ; 1,1 M lignes et un commentaire **338 ms et 279 Mo** au lieu de 7 662 ms et 1 739 Mo ; instruction, CDATA, commentaires entre les lignes : coupés. [V] X1 : 36 548 lectures tronquées, toutes coupées malgré les sections, résultat identique. **Reste** : une section qui **cite `</sheetData>`** rétablit l'analyse complète (3,2 s et 1,1 Go pour 45 Ko ; 6,5 s, 2,3 Go et arrêt avec un tas de 1 Go pour 95 Ko) : MC19-COORD-1 |
| MC19-R-1 (part de la coordination) : signal `blankTail` | **fait en partie** | [V] Sens juste sur les feuilles conformes : X1 (1 300 cas vrais, identiques à l'oracle, coupe et repli), E5 (`v`, `is`, `f` ; `xm:f` après `sheetData` exclu ; valeur dans un commentaire, une CDATA, une instruction exclue). [V code] `csv.ts:32-36` : champ facultatif, présent seulement avec `truncated` (`xlsx.ts:270`). **Mais** : faux positif quand une section cite `</sheetData>` (MC19-COORD-1) ou avec `<?>` (MC19-COORD-2) ; et **aucun appelant ne le lit** à `b668adb` (`grep -rn blankTail src` : `csv.ts` et `xlsx.ts` seulement) : le refus et le message de MC19-R-1 (R) et MC19-M-5 (M) sont inchangés (commande 8 E5 ; mesure `fmt_100_20000`) |
| `truncated` garde son sens | **fait** | [V] X1 : `truncated` vrai si et seulement s'il reste des lignes de `sheetData` après la borne, sur les deux chemins ; les lignes hors `sheetData` ne comptent jamais |
| XML bien formé après la coupe (contrôle externe) | **fait** | [V] 800 textes coupés sur 800 acceptés par `xmllint` et par expat, dont 762 avec des sections. Exceptions connues, fichiers fabriqués : imbrication de `sheetData`, `row` d'extension dans une ligne (E6) |
| Sûreté : DTD, section non refermée → repli | **fait** | [V] E4 : repli (texte d'origine analysé) et même refus que la lecture complète. [V code] `tags` rend `undefined` sur `<!` autre que commentaire ou CDATA, ou sur une section sans fin ; `cutSheetXml` rend alors `null` (l. 222-233) |
| Coût sur un million de lignes avec un commentaire | **fait** (hors MC19-COORD-1) | [V] Tableau des mesures ; test versionné « (préfixe « », commentaire) » sous 1 500 ms |
| Tests XLSX de R et M | **fait** | [V] 24 fichiers, 410 tests ; e2e `connectors` (2) et `imports-refus` (2) ; essais de R E1 à E6 rejoués (E6 : 208 ms au lieu de 1,1 s) ; typage vert |

### Groupe 2 : presse-papiers

| Point | État | Preuve |
|---|---|---|
| MC18-COORD-8 (`5764a44`) : « la première erreur est rendue » gardée par un test | **fait** | [V] Test « les deux presse-papiers en échec » ; mutation CM5 (`failure = { error }`) **détectée** |
| MC19-P-5 (`1f4e9d4`) : une seconde copie en échec ne fait plus oublier le premier secret | **fait** | [V code] `secret-clipboard.ts:51-60` : `writeText` d'abord, puis `cancelTimer()` et nouvelle empreinte. [V] Test versionné ; mutations CM1 (ancien ordre), CM2 (minuterie annulée avant), CM3 (empreinte oubliée avant) **détectées**. [V] C3 : après l'échec, presse-papiers **et sélection** gardent le premier jeton, toujours suivi ; la fermeture (`deferQuitForSecret`) est différée, vide les deux, puis quitte une fois |
| Course : minuterie du premier secret pendant la seconde écriture | **fait** (aucune fuite) | [V] C1a : lecture avant l'écriture : le premier est effacé, puis le second est écrit, suivi, une seule minuterie, effacé au délai. C2 : écriture en échec : le premier est effacé par sa minuterie, rien n'est suivi ni laissé. C4 : deux copies simultanées : une seule minuterie, le dernier suivi. C1b : écriture arrivée entre la lecture et l'effacement : la minuterie du premier efface le **second** du presse-papiers principal juste après la copie (sans risque ; MC19-COORD-8) |
| Aucune régression de la sélection primaire ni de la fermeture | **fait** | [V] 13 tests sur 13 (dont sélection, fermeture, lecture bloquée, lecture en échec) ; C3 ; CM4 (minuterie de la première jamais annulée) détectée |

### Groupe 3 : contrôle statique de `recordedAs`

| Point | État | Preuve |
|---|---|---|
| MC18-R-10 (`5764a44`, `ca10195`) : seuls `session.ts` et `proposals.ts` emploient `recordedAs` ; une mention en commentaire ne compte pas | **fait en partie** | [V] Test vert à `b668adb` alors que K cite `recordedAs` en commentaire (`sync/service.ts:1114`). [V] RM4 (clé `recordedAs:` ajoutée dans `sync/service.ts`) **détectée**. **Non détectés** : emploi abrégé `{ recordedAs }` (RM1), clé entre guillemets (RM2), accès par crochets (RM3) : MC19-COORD-7 |

### Groupe 4 : export `.vsdx`

| Point | État | Preuve |
|---|---|---|
| MC18-VSDX-3 (`8c997e9`) : titre long coupé seul, référence, projet et « [supprimé] » gardés | **fait** | [V code] `dependency-graph.ts:17-23`. [V] Test unitaire ; V1 : titre de 500 caractères, projet de 200 (bornes des contrats), objet supprimé → libellé de **300** caractères qui finit par « … (Projet …) [supprimé] », non recoupé par l'écrivain ; titre exactement à la place : non coupé ; une de plus : coupé ; blancs et sauts de ligne ramenés à un espace. Mutations VM2, VM3, VM4 détectées. Limite : coupe en unités UTF-16 (MC19-COORD-9) |
| MC18-VSDX-4 (`8c997e9`) : tests manquants | **fait en partie** | [V] `includeClosed` : test d'intégration (2 liens sans, 3 avec) ; VM1 détectée. **Reste** la seconde moitié : correspondance `replaceConfirmed` → `overwrite` de l'écran (`ExportDependenciesAction.tsx:31`) toujours sans test (`git grep` à `b668adb`) : MC19-COORD-10 |
| MC18-VSDX-6 (`8c997e9`) : nom de page qui dit le sens des flèches | **fait** | [V] `export-vsdx.ts:30-31` ; tests d'intégration ; VM5 détectée ; e2e réussi. Longueur : « Dépendances — » + nom (200 au plus) + « (flèches : amont → aval) » = 239 caractères au plus, sous la coupe de 300 de l'écrivain. [H] Acceptation de « : » et « → » dans un nom de page par Visio : non vérifiable ici (MC18-VSDX-9) |
| MC19-L-1 (`78c288e`) : marque `formats:vsdx:export` | **fait** (part de la coordination) | [V] Commande 9 : la marque est reconnue comme preuve réussie. **Reste** (L) : déclarer l'opération `export` de `vsdx` dans `pieces.ts` et régénérer la matrice ; à `b668adb`, `MATRICE.md:111` dit toujours « à faire (cible F2) » |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC19-COORD-1 | **réserve** (bloquante pour l'emploi de `blankTail` par R et M ; pas pour l'intégration : aucun appelant, et le repli est l'ancien comportement) | **La fin de `sheetData` est cherchée sans sauter les sections** (`xlsx.ts:224` : `xml.indexOf('</' + nom, …)`), alors que tout le reste de la coupe les saute. Une section (commentaire, CDATA, instruction) qui **cite `</sheetData>`** à l'intérieur de `sheetData` déplace la fin :<br>(a) **coût** : placée en tête de `sheetData`, aucune ligne n'est comptée et toute la feuille est analysée. [V] 45 800 octets : **3 239 ms, 1 089 Mo** ; 94 746 octets : **6 501 ms, 2 329 Mo**, **processus arrêté** avec un tas de 1 Go. C'est le cas de MC19-M-1, avec vingt caractères de plus ;<br>(b) **exactitude de `blankTail`** : placée après la coupe, les valeurs qui la suivent sont prises pour des valeurs hors de `sheetData`. [V] E2 : 5 lignes de valeurs, 5 lignes mises en forme, la section, 2 lignes de valeurs, borne 5 : **`blankTail: true`** pour les trois sortes de section. Un appelant qui suivrait la documentation (« l'appelant peut alors lire le tableau comme complet », `csv.ts:33-34`) perdrait deux lignes en silence | Chercher la balise fermante avec `tags` : `const close = firstTag(xml, '</' + nom échappé + '\\s*>', data.index + data[0].length) ; if (close === undefined) return null ; const end = close === null ? -1 : close.index`. Essayé (`coord/correctif-propose-xlsx.diff`) : 21 tests versionnés et 19 essais verts, X1 identique, E2 juste ; 45 Ko : 210 ms et 156 Mo ; 95 Ko : 457 ms et 252 Mo. Ajouter E2 au test versionné |
| MC19-COORD-2 | mineur (fichier fabriqué, XML non conforme) | **`<?>` (instruction sans cible) : la coupe et l'analyseur ne s'accordent pas.** L'analyseur ferme l'instruction aussitôt (`xml.ts:79`, `indexOf('?>', i)`) ; `tags` cherche `?>` à partir de `i + 2` (`xlsx.ts:195`) et saute les lignes jusqu'à l'instruction suivante. Le texte coupé contient alors plus de `maxRows` lignes ; la boucle de `readSheet` (l. 277-281) recalcule `blankTail` sur ces seules lignes et **écrase** la valeur de la coupe. [V] E3 : 10 lignes, borne 3 : `blankTail: true` alors que les lignes 9 et 10 portent des valeurs | Chercher la fin d'une instruction à partir de `m.index + 1`, comme l'analyseur (essayé dans le même correctif : E3 juste). Dans la boucle, ne recalculer `blankTail` que pour la lecture complète (repli), jamais après une coupe |
| MC19-COORD-3 | mineur (tests) | **Les tests versionnés ne gardent ni le saut des sections dans `sheetData`, ni le repli.** [V] XM1 (CDATA non sautée), XM2 (sections non sautées dans le comptage des lignes), XM6 (borne du repli retirée), XM7 (`blankTail` du repli toujours vrai) **passent les 21 tests** ; mes essais les détectent. Le test « commentaire, instruction, CDATA » place les sections **avant** `sheetData` (où elles n'influent pas sur le comptage) et ne contient **aucune CDATA**. L'ancien test « coupe non sûre », seul garde du repli (XM4 de MC18), a été transformé : régression de couverture. L'en-tête du fichier (l. 1-6) dit encore que la coupe est refusée en présence d'une section | Ajouter un différentiel avec sections entre les lignes, entre les cellules et dans un texte en ligne (CDATA comprise), comme X1 ; un test du repli (aujourd'hui `<!-- </sheetData> -->` le provoque ; après MC19-COORD-1, l'appeler sur un texte où la coupe est impossible) ; mettre l'en-tête à jour |
| MC19-COORD-4 | information | `47b9d5e` remplace l'échappement `﻿` par le caractère U+FEFF lui-même, invisible, dans l'expression de la déclaration (`xlsx.ts:221`, octets `EF BB BF` vus par `od -c`). Comportement inchangé (X1, variante BOM), changement non annoncé dans le message ; un éditeur qui retirerait ce caractère rendrait l'expression invalide (`/^?…/`) | Rétablir `﻿` |
| MC19-COORD-5 | information (vérité du compte rendu) | `47b9d5e` : « R et M l'adoptent, sans changer leurs refus actuels » : aucun appelant ne lit `blankTail` à `b668adb` [V `grep`] ; le futur n'est pas dit. « xlsx-sheet verts (21) » : `xlsx-sheet` compte 13 tests, 21 est le total des deux fichiers. « 5 mutations détectées » : non identifiables ; j'en trouve 4 sur 8 par les tests versionnés, dont une par la durée seulement | Écrire « à adopter par R et M (demande) » ; compter par fichier |
| MC19-COORD-6 | information (limites inchangées, fichiers fabriqués) | (1) Le texte situé après la coupe n'est jamais lu : une section non refermée après la coupe, précédée d'une valeur, donne 4 lignes au lieu du refus de la lecture complète (E4, déjà vrai depuis `b6eb29a`). (2) Un `<v>` hors d'une cellule (`extLst` d'une ligne) : la coupe dit « pas vide », le repli « vide » (sens prudent, E5). (3) MC18-XLSX-2 (2), (3) et MC19-M-8 inchangés (E6 ; mesure `ext_row4_2600` : « illisible ») | Aucune obligatoire ; MC19-M-8 reste à traiter si la coordination le juge utile (ne compter que les `row` enfants de `sheetData`) |
| MC19-COORD-7 | mineur (tests ; garde de K-15) | **Le contrôle statique de `recordedAs` ne voit que deux écritures.** `/\brecordedAs\??\s*:|\.recordedAs\b/` (`session-recorded-as.test.ts:23`) manque l'emploi abrégé `{ recordedAs }`, naturel pour un appelant qui prépare la valeur avant `session.record(…)`, la clé entre guillemets et l'accès par crochets. [V] RM1, RM2, RM3 ajoutés dans `sync/service.ts` (K) : le test reste vert ; RM4 (`recordedAs:`) : détecté | Retirer les commentaires (`/\/\*[\s\S]*?\*\//g`, `/\/\/.*$/gm`) puis chercher `\brecordedAs\b` ; ou lister les identifiants et chaînes avec l'analyseur lexical de TypeScript (`ts.createScanner`) |
| MC19-COORD-8 | information (presse-papiers) | (1) Le nouvel ordre ouvre une fenêtre où la minuterie du premier secret court pendant l'écriture du second. Aucune fuite (C1a, C2), mais si l'écriture aboutit entre la lecture et l'effacement de cette minuterie, le **second** jeton est effacé du presse-papiers principal juste après « copié » (C1b ; seulement à la 60ᵉ seconde, sans risque). (2) Écriture partielle (presse-papiers écrit, puis erreur) : le second jeton n'est suivi par personne et reste (C5) ; c'était déjà le cas avant. (3) Écran de P (`PromoteWizard.tsx:188-191`) : après un second clic en échec, l'état passe à `ok: false` et la fermeture du panneau n'appelle plus `shell.clearCopiedSecret` ; le premier jeton est maintenant effacé au délai ou à la fermeture de l'application, pas à la fermeture du panneau | (3) pour P : appeler `shell.clearCopiedSecret` à la fermeture dès qu'une copie a réussi (l'appel n'efface que le secret suivi). (1), (2) : aucune obligatoire |
| MC19-COORD-9 | information (`.vsdx`) | La coupe du titre compte en unités UTF-16 : un emoji à la limite laisse une demi-paire avant « … » (V1), écrite U+FFFD dans le fichier. Même comportement que la coupe de l'écrivain de L | Couper sur `Array.from(title)` si on le veut |
| MC19-COORD-10 | mineur (tests ; vérité) | MC18-VSDX-4 n'est traité qu'à moitié : la correspondance `replaceConfirmed` → `overwrite` de l'écran (VM8 de la revue `.vsdx`) reste sans test, alors que le message de `8c997e9` annonce « suites MC18-VSDX-3, -4, -6 » sans réserve | Essai `unit-web` de l'action, ou e2e avec une destination créée après la fenêtre ; ou écrire la limite |

## Mutations

Faites dans `$SP/rv20-COORD` ; restauration par `git checkout --` et `git diff --quiet` vérifié après chacune (`coord/mut-xlsx.json`, `coord/mut-autres.json`). Détecteurs : tests du groupe, puis mes essais pour la lecture XLSX.

| Mutation | Tests versionnés | Essais du relecteur |
|---|---|---|
| XM1 CDATA non sautée (repli) | **non détectée** | détectée (X1 : replis) |
| XM2 sections non sautées dans le comptage des lignes | **non détectée** | détectée (X1, E2) |
| XM3 commentaire = renoncer (ancien comportement) | détectée, **par la durée seulement** (test d'un million de lignes avec commentaire) | détectée |
| XM4 `blankTail` sans la fin de `sheetData` | détectée (`xm:f`) | détectée |
| XM5 formule seule non comptée comme valeur | détectée | détectée |
| XM6 borne du repli retirée | **non détectée** | détectée (X1, variante repli) |
| XM7 `blankTail` du repli toujours vrai | **non détectée** | détectée |
| XM8 lignes après `sheetData` comptées (MC18-XLSX-1) | détectée (ancrages `xdr:row`) | détectée |
| CM1 ancien ordre (oubli avant écriture) | détectée (MC19-P-5) | — |
| CM2 minuterie annulée avant l'écriture seulement | détectée | — |
| CM3 empreinte oubliée avant l'écriture seulement | détectée | — |
| CM4 minuterie de la première jamais annulée | détectée (MC18-COORD-3) | — |
| CM5 dernière erreur au lieu de la première | détectée (MC18-COORD-8) | — |
| RM1 `{ recordedAs }` dans `sync/service.ts` | **non détectée** | — |
| RM2 `{ 'recordedAs': … }` | **non détectée** | — |
| RM3 `x['recordedAs']` | **non détectée** | — |
| RM4 `{ recordedAs: … }` | détectée | — |
| VM1 `includeClosed` ignoré | détectée | — |
| VM2 ancien libellé (coupe du libellé entier) | détectée | — |
| VM3 un caractère de trop | détectée | — |
| VM4 projet hors du calcul de la place | détectée | — |
| VM5 nom de page sans le sens des flèches | détectée | — |

Bilan : lecture XLSX 4 sur 8 par les tests versionnés (dont une par la durée), 8 sur 8 par les essais ; presse-papiers 5 sur 5 ; `recordedAs` 1 sur 4 ; `.vsdx` 5 sur 5.

## Vérité du compte rendu (messages de commit)

- Chronologie : `53b688e` 13:13:10Z, `8c997e9` 13:25:28Z, `5764a44` 13:27:03Z, `ca10195` 13:50:46Z, `47b9d5e` et `1f4e9d4` 14:17:29Z, `78c288e` 14:17:31Z, assemblage `b668adb` 14:17:42Z ; auteur = commit partout. Les constats traités (MC19-R-1, M-1, M-5, P-5, L-1) viennent de revues faites entre 13:51Z et 14:15Z sur `ecb9edb` : ordre cohérent.
- `53b688e` : « 5 tests du fichier, 18 avec xlsx-sheet » : [V] (5 + 13). « échoue sur b6eb29a » : cohérent avec XM8 détectée [V en partie, non rejoué sur `b6eb29a`].
- `5764a44` : « 32 ciblés verts » : [V] 6 + 13 + 12 + 1. « un emploi ajouté ailleurs fait échouer le test (essayé) » : vrai pour la clé `recordedAs:` (RM4), pas pour les autres écritures (MC19-COORD-7). « la mutation « dernière erreur » est détectée » : [V] CM5.
- `8c997e9` : « (4) et (5) verts ; 3 mutations détectées » : [V] comptes ; 5 sur 5 ici. « suites MC18-VSDX-3, -4, -6 » : -4 à moitié (MC19-COORD-10).
- `ca10195` : « commentaire ignoré, emploi ajouté ailleurs détecté » : [V] pour le commentaire de K et la clé ; incomplet (MC19-COORD-7).
- `47b9d5e` : « xlsx-lignes-bornees (8) » : [V]. « truncated garde son sens » : [V] X1. « DTD ou section non refermée : lecture complète » : [V] E4. « une feuille avec un commentaire était analysée en entier (1 à 2 Go) » : [V], corrigé hors MC19-COORD-1. « R et M l'adoptent », « xlsx-sheet verts (21) », « 5 mutations détectées » : MC19-COORD-5. Le remplacement de `﻿` n'est pas annoncé (MC19-COORD-4).
- `1f4e9d4` : « Test (échoue sur l'ancien ordre) ; 13 tests de secret-clipboard verts » : [V] CM1, 13 tests.
- `78c288e` : « Preuve citable par la déclaration du format .vsdx de L » : [V] commande 9 ; la case reste « à faire » tant que L ne déclare pas l'opération.

## Verdicts

**Lecture XLSX bornée : levée sous réserves.** MC18-XLSX-1, MC18-XLSX-2 (1) et MC18-XLSX-3 sont levés. La coupe est exacte (3 000 feuilles aléatoires, 36 548 lectures tronquées identiques à la lecture complète, sections n'importe où, y compris dans un texte en ligne), bien formée (800 sur 800 par `xmllint` et expat) et sûre (DTD et sections non refermées : repli et même refus). Le cas de MC19-M-1 tombe de 6,3 s et 1,1 Go à 0,24 s et 0,16 Go. Les tests XLSX de R et M passent (410 tests, 4 e2e). **Réserve MC19-COORD-1** : une section qui cite `</sheetData>` rétablit l'analyse complète (arrêt du processus avec un tas de 1 Go pour 95 Ko) et rend `blankTail` faux. Elle est à corriger **avant** que R ou M n'emploient `blankTail` (correctif de 5 lignes essayé) ; elle ne bloque pas l'intégration, car le repli est l'ancien comportement et aucun appelant ne lit le signal. Mineurs : MC19-COORD-2 (`<?>`) et MC19-COORD-3 (tests du saut des sections et du repli). MC19-R-1 et MC19-M-5 restent ouverts côté R et M : le signal existe, personne ne l'emploie.

**Presse-papiers : levée.** MC19-P-5 et MC18-COORD-8 sont faits et gardés par des tests (5 mutations sur 5). La course entre la minuterie du premier secret et la seconde écriture ne fait ni fuite ni perte de suivi, et la sélection primaire comme la fermeture sont intactes. Information MC19-COORD-8, dont une demande à P (fermeture du panneau après un second clic en échec).

**Contrôle statique de `recordedAs` : levée sous réserves (mineur MC19-COORD-7).** La mention de K en commentaire ne fait plus échouer le test, et une clé `recordedAs:` ajoutée ailleurs est détectée. En revanche, l'emploi abrégé `{ recordedAs }`, la clé entre guillemets et l'accès par crochets passent le test.

**Export `.vsdx` : levée sous réserves (mineur MC19-COORD-10).** MC18-VSDX-3 et MC18-VSDX-6 sont faits ; les libellés tiennent aux bornes des contrats et 5 mutations sur 5 sont détectées. La moitié `includeClosed` de MC18-VSDX-4 est faite ; la moitié « écran » reste sans test. La marque `formats:vsdx:export` est reconnue comme preuve ; la case « Exporter » attend la déclaration de L (MC19-L-1). L'e2e du produit assemblé est réussi.

**Écritures hors de `$SP`** : chaque `npx` écrit un journal de débogage dans `/root/.npm/_logs` (npm en garde 10, rotation automatique) ; les 11 journaux présents à 14:39Z viennent de mes lancements (`cwd` = `rv20-COORD`). Je ne les ai pas supprimés. Aucune autre écriture sous `/root` (`find -newer`), le dépôt principal est propre.

## Suites données par la coordination (2026-10-01)

- **Intégré** au moment C MC19 : lecture XLSX bornée (`53b688e` déjà intégré, `5764a44`, `47b9d5e`), presse-papiers (`5764a44`, `1f4e9d4`), contrôle de `recordedAs` (`5764a44`, `ca10195`), export `.vsdx` (`8c997e9`, `78c288e`).
- **MC19-COORD-1** (réserve) : **corrigé avant intégration** (`8bb7ee5`, correctif proposé par le relecteur) : la fin de `sheetData` est cherchée par le parcours qui saute commentaires, CDATA et instructions ; test d'une ligne vide après la borne suivie d'un commentaire qui cite `</sheetData>` puis d'une valeur (échoue sur `1f4e9d4`, réussit sur `8bb7ee5`). **MC19-COORD-2** (`<?>` sans cible) et **MC19-COORD-3** (tests des sections dans `sheetData` et du repli sur DTD) : faits dans le même commit. **MC19-COORD-7** : contrôle de `recordedAs` élargi (abrégé, guillemets, crochets détectés ; commentaires ignorés ; essayé). `8bb7ee5` sera relu au prochain moment C, avec l'emploi de `blankTail` par R et M (demandé).
- Message de `47b9d5e` (« R et M l'adoptent ») : inexact à ce jour, l'emploi est demandé dans les livraisons de ce moment C.
- **MC19-COORD-10** : la correspondance `replaceConfirmed` → `overwrite` de l'écran n'est distinguable que lors d'une course ; limite de test notée.
- Information pour P (presse-papiers) : après un second clic en échec, la fermeture du panneau n'efface plus ; le premier jeton reste effacé au délai et à la fermeture de l'application (transmis à P).
- **Écritures hors du dossier de travail** : journaux de `npx` dans `/root/.npm/_logs` (rotation de npm à 10 fichiers) : les consignes des relecteurs redirigeront `npm_config_cache` sous `$SP`.
