# Vérification ciblée : correctif de la coordination e285e05 (MC20-R-1, fin vide d'un CSV)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-10-01**, de 16:22Z à 16:37Z environ (`date -u`).

Lecture seule sur le dépôt principal : seules commandes `git worktree add`, `git log`, `git show`, `git diff`, `git grep`, `git merge-tree --write-tree` (calcul en mémoire, aucune référence créée), puis `git worktree remove --force` et `prune`. Aucun commit, aucune poussée.

- Worktree jetable `$SP/rv21-csv`, détaché sur **`e285e05`** (`node_modules` lié à `$SP/wt-ec25/node_modules`), retiré à la fin.
- `HOME`, `XDG_CACHE_HOME`, `XDG_DATA_HOME`, `XDG_CONFIG_HOME`, `XDG_RUNTIME_DIR`, `TMPDIR` redirigés sous `$SP/gen/mc22/CSV/`, `npm_config_cache` sous `$SP/gen/mc22/npm-cache`. Aucun parcours Electron (non demandé). Mes journaux npm sont sous `$SP/gen/mc22/npm-cache/_logs` ; les deux journaux de `/root/.npm/_logs` datés de 16:28Z viennent d'un `npm run typecheck` lancé dans le dépôt principal (`.npmrc` de `/home/user/project-os-desktop` chargé), pas de mon worktree.
- Journaux et mesures : `$SP/gen/mc22/CSV/`. Copie des essais : `$SP/gen/mc22/essais-COORD-CSV.test.ts.txt`.

**Têtes vérifiées**

- Correctif : `e285e05` (16:22:09Z), parent `59e0cee` (16:12:39Z, MC20-K-1), lui-même sur `0405748` (assemblage d'essai `mc22-essai`, qui contient R). Diff `59e0cee..e285e05` : `src/core/imports/csv.ts` (+38 −3 : `blankRest`, appel à la coupe, commentaire de `blankTail`) et `tests/unit/csv-fin-vide.test.ts` (nouveau, 60 lignes). Aucun autre fichier.
- R : `4964b6e` ; M : `fbc4489`. [V] `csv.ts` est identique à `59e0cee` dans `4964b6e`, `fbc4489` et `0405748` (`git diff --quiet`). [V] `git merge-tree --write-tree 4964b6e e285e05` et `fbc4489 e285e05` : sans conflit.

## Commandes et résultats exacts

| # | Commande ou parcours | Où | Résultat |
|---|---|---|---|
| 1 | `npm run -s typecheck` | `e285e05` | **sortie 0** (7,4 s) (`CSV/typecheck.log`) |
| 2 | `npx vitest run --no-cache tests/unit/csv-fin-vide.test.ts tests/unit/csv.test.ts tests/unit/csv-lecture-lineaire.test.ts tests/unit/csv-tableau-borne.test.ts` | `e285e05` | **18 réussis sur 18**, 4 fichiers, 0,94 s (`CSV/vitest-base.log`) |
| 3 | Essais `tests/unit/zz-essais-coord-csv.test.ts` (non versionné) : E1 `\s` et `trim` sur 0 à 0xFFFF ; E2 41 cas ciblés ; E3 400 000 textes tirés au hasard ; E4 forme du résultat et `tableFromRecords`. Oracle : lecture complète par la **version précédente** de `csv.ts` (`59e0cee`, copie non versionnée `zz-csv-ancien.ts`), indépendante de `blankRest` | `e285e05` | **4 réussis** (`CSV/essais.jsonl`). Deux passages précédents ont échoué sur mes propres réglages (seuil de cas positifs, délai de 20 s), jamais sur un écart : 0 écart à chaque passage |
| 4 | `node exhaustif.mjs` (paquets esbuild de `csv.ts` `e285e05` et `59e0cee`) : **toutes** les fins de 1 à 7 caractères sur l'alphabet {espace, séparateur, autre séparateur, `"`, CR, LF, `x`, U+00A0}, trois séparateurs, deux débuts (`a\n` ; `"p\rq";r\r`, CR dans un champ et CR seul juste avant la coupe), `maxRecords: 1` | `$SP/gen/mc22/CSV` | **14 380 461 lectures coupées, 970 329 fins vides, 0 écart** (15 s) (`CSV/exhaustif.jsonl`) |
| 5 | `node --expose-gc bench.mjs`, `bench2.mjs`, `bench3.mjs` : coût de `blankRest` sur 9,5 Mo après une coupe à 10 002 enregistrements | `$SP/gen/mc22/CSV` | tableau « Coût » plus bas (`CSV/bench.jsonl`) |
| 6 | `npx vitest run --no-cache` sur les 26 fichiers `tests/{unit,integration}/{imports,csv,xlsx,connectors,formats-pieces}*.test.ts` | `e285e05` | **342 réussis sur 342** (`CSV/vitest-tete.log`) |
| 7 | Essais `tests/integration/zz-essais-coord-csv-R.test.ts` (non versionné, `env.makeApp`, `imports.preview` puis `imports.execute`), `service.ts` de R **tel quel** (`csvBlankTail`) | `e285e05` | **3 échecs attendus** : C2, C2b, C3 acceptés, **4 000 créés, la valeur perdue sans message** (MC20-R-1 reproduit à la tête `e285e05`) ; 5 réussis (`CSV/essais-R-avant.log`, `CSV/essais-R.jsonl`) |
| 8 | Même essai après remplacement, dans `service.ts:223`, de `csvBlankTail(decoded.text, read, delimiter)` par `read.blankTail` | `e285e05` + 1 ligne | **8 réussis sur 8** (`CSV/essais-R-apres.log`) ; `npm run -s typecheck` : sortie 0 ; les 26 fichiers de la ligne 6 : **342 réussis sur 342** (`CSV/vitest-remplacement.log`) |
| 9 | `git checkout -- src/backend/modules/imports/service.ts` | `rv21-csv` | `git diff --quiet` vrai ; `git status --short` : seuls mes 4 fichiers non suivis |
| 10 | `python3 mut-csv.py` : 6 mutations de `blankRest`, détecteurs `csv-fin-vide.test.ts` et `csv.test.ts`, rapporteur JSON, restauration par `git checkout --` | `rv21-csv` | Témoin : **9 réussis**. **6 détectées sur 6** ; `git diff --quiet` vrai et `git status --untracked-files=no` vide après chacune (`CSV/mut.log`, `CSV/mut.json`) |
| — | `npm run verify`, `check-overlaps`, e2e | — | Non lancés (consigne ; correctif sans écran) |

### Coût (Node 22.22.2, `node --expose-gc`, médiane de 5 appels sauf `bench3`, un processus par cas)

Texte : en-tête, 10 lignes, lignes vides jusqu'à 10 002 enregistrements, puis la fin indiquée ; `parseCsv(text, ';', { maxRecords: 10 002 })`. « Ancien » : même appel sur `csv.ts` de `59e0cee` (sans `blankRest`).

| Fin après la coupe | Taille | Nouveau | Ancien | `blankTail` |
|---|---|---|---|---|
| `\n` × 9,5 M | 9,5 M car. | 54 ms (47 ms seul) | 3 ms | oui |
| `          ;\r\n` répété | 9,5 M | 203 ms | 4 ms | oui |
| `"";""\r\n` répété | 9,5 M | 63 ms | 2 ms | oui |
| U+00A0 × 9,5 M, puis `\n` | 9,5 M | 245 ms | 2 ms | oui |
| U+3000 × 9,5 M, puis `\n` (cas le plus lent) | 9,5 M | 442 ms (535 ms seul) | 2 ms | oui |
| un champ `"` + 9,5 M espaces + `"` | 9,5 M | 247 ms | 3 ms | oui |
| un champ `"` + 9,5 M espaces, **jamais refermé** | 9,5 M | 228 ms | 2 ms | non |
| `x` puis `\n` × 9,5 M (**valeur juste après la coupe**) | 9,5 M | **0,9 ms** (5,8 ms seul) | 1,4 ms | non |
| `\n` × 9,5 M puis `x` (valeur à la fin) | 9,5 M | 95 ms | 0,7 ms | non |
| 9,5 Mo de `a;1\n` (**commence par une valeur**) | 9,5 M | **1,6 ms** | 1,0 ms | non |
| espaces : 2,4 / 4,75 / 9,5 M | — | 61 / 122 / 263 ms | < 1 ms | oui |

Mémoire, chaîne plate comme un texte décodé (`bench3`) : tas +2,4 Mo pendant l'appel quelle que soit la fin (les 10 002 enregistrements ; même valeur quand la fin commence par une valeur) ; U+3000 : +6,5 Mo de déchets passagers (caractères sur deux octets), **rien de gardé** après le ramasse-miettes (écart négatif).

## Points vérifiés

| Point | État | Preuve |
|---|---|---|
| **1. Exactitude : `blankTail` si et seulement si la lecture complète ne trouve, après la coupe, que des enregistrements blancs et aucun guillemet jamais refermé** | **vérifié** | [V raisonnement] À la coupe, `parseCsv` est en début d'enregistrement (`cell = ''`, `blank`, `!wasQuoted`, `!quoted`). Tant qu'aucune cellule n'a de valeur, son état utile se réduit à (`quoted`, `wasQuoted`) ; `blankRest` tient (`quoted`, `closed`) avec `closed` ≡ `wasQuoted && !quoted`. Chaque transition correspond : ouvrant si `"` sans champ fermé (`csv.ts:104` / `:166`, espaces avant admis dans les deux) ; dans un champ, `""` donne une valeur (`:82-87`) et `blankRest` le voit comme fermant puis `"` après un champ fermé (`:155-158`, `:170`) ; CR, LF, CRLF dans un champ sont blancs (`:92-97` / `\s`) ; séparateur, CR, LF hors champ remettent le champ à zéro (`:114-130` / `:162-165`) ; fin dans un champ ouvert : problème « jamais refermé » / `return !quoted`. [V] E1 : `\s` et `trim` classent exactement les mêmes 25 unités de code sur 0 à 0xFFFF (U+FEFF, U+00A0, U+202F, U+3000, U+2028 compris ; U+200B, U+0085, U+180E non blancs pour les deux), Node 22.22.2, Unicode 17.0. [V] E2, 41 cas : tabulation séparateur (`\t;` → valeur `;`), virgule (`;` → valeur), BOM seul ou entre guillemets (blanc), BOM puis `"x"` (valeur), blancs Unicode, CR seul, CRLF à la coupe (`parseCsv` consomme CRLF avant la coupe, `blankRest` commence après le LF), guillemet précédé d'espaces ou d'U+00A0, champ fermé puis espaces (blanc) ou puis `x` ou `"` (valeur), `""""`, `" "" "`, `";"`, fin dans un champ ouvert, texte vide après la coupe (`i < n` : pas de `truncated`, pas de `blankTail`) : **0 écart**. [V] E3 : 400 000 textes, trois séparateurs, alphabet de 20 symboles (dont `\t`, `,`, `;`, U+00A0, U+FEFF, U+3000, U+2028, U+200B, U+0085, U+202F, U+000B), longueurs jusqu'à 160, `maxRecords` 1 à 6 : 364 574 coupes, 12 498 fins vides, **0 écart** ; enregistrements, problèmes et coupe identiques à la version précédente, avec et sans `raw`. [V] Exhaustif (commande 4) : **0 écart** sur 14,4 millions de lectures. Seule nuance : `maxRecords: 0` (MC20-COORD-CSV-4) |
| **2. Coût : linéaire, arrêt à la première valeur, rien de gardé** | **vérifié** | [V] Tableau « Coût » : 2,4 / 4,75 / 9,5 M espaces → 61 / 122 / 263 ms (linéaire) ; valeur juste après la coupe : 0,9 ms ; texte de 9,5 Mo commençant par une valeur : 1,6 ms (contre 1,0 ms avant) ; pire cas mesuré 0,44 à 0,54 s (9,5 M × U+3000) ; aucune mémoire gardée. Le coût s'ajoute à toute lecture coupée, même quand l'appelant ne lit pas `blankTail` (MC20-COORD-CSV-3) |
| **3. Compatibilité des appelants** | **vérifié** | [V `git grep`] Appelants de `parseCsv` avec `maxRecords`, identiques à `e285e05`, `4964b6e`, `0405748` (et `fbc4489` pour M) : `imports/service.ts:221` (R : n'utilise que `truncated` via `csvBlankTail`, `tooManyRows` et `tableFromRecords`) et `connectors/files.ts:138` (M : `if (parsed.truncated) throw`) ; `readTable` (via `tableFromRecords`), `detectDelimiter` et `mpx.ts:199` sans `maxRecords` (pas de `blankRest`). Ni l'un ni l'autre ne lit `blankTail` d'un CSV : comportement inchangé. [V] E2, E3, exhaustif : `records`, `issues`, `truncated` égaux à ceux de `59e0cee` dans tous les cas, avec et sans `raw` ; E4 : `tableFromRecords` et `readTable` égaux à l'ancien résultat, `CsvTable` sans `blankTail` (non propagé, comme pour XLSX) ; clés du résultat `records, issues, truncated, blankTail` (champ déjà déclaré pour XLSX, commentaire étendu). [V] Commande 6 : 342 tests d'import, CSV, XLSX et connecteurs réussis ; commande 1 : typage vert ; fusion avec R et M sans conflit |
| **4. Remplacement prévu pour R (`read.blankTail`)** | **vérifié (essai non versionné)** | [V] Avant (commande 7, `service.ts` de R tel quel à `e285e05`) : C2, C2b, C3 acceptés, 4 000 créés, « Tardive », « Total », `"` et `;` perdus sans message : **MC20-R-1 reste ouvert dans le produit assemblé tant que R n'a pas changé son appel**. Après (commande 8) : **C2, C2b, C3 (`""""`, `";"`) refusés** avec le message exact « Le fichier compte plus de 10 002 lignes écrites (lignes vides comprises), avec des valeurs au-delà : la lecture s'arrête là (4 000 lignes de données lues ; … ». Restent acceptés : C1 (10 lignes + 9,5 Mo de `\n`, de `;;;;;;\r\n`, de `"";"";""\r\n` : 132 à 166 ms, 10 créés à l'exécution), C3 `"";""` (4 000 créés), X1 (classeur de 4 000 lignes mis en forme jusqu'à 20 000 : 570 ms, 4 000 créés) ; témoins inchangés (LF + « Total » : refus exact ; 6 000 lignes : « contient plus de 5 000 lignes »). Effets en plus : C4 (valeur au 10 002e enregistrement, fin vide) **accepté, 4 001 créés dont « Tardive »** (MC20-R-2 levé) ; C1b (CSV entier en CR seul, 4 000 lignes + 7 000 vides) **accepté, 4 000 créés**, refusé avant avec « avec des valeurs au-delà » alors qu'il n'y en avait pas. Typage vert avec `csvBlankTail` devenu inutilisé (non signalé). Fichier remis (commande 9) |
| **5. Mutations de `blankRest`** | **6 détectées sur 6** | Tableau « Mutations ». Les tests du correctif n'emploient que le point-virgule et aucun blanc Unicode (MC20-COORD-CSV-2) |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC20-COORD-CSV-1 | **réserve** (état du produit, pas défaut du correctif) | **À la tête `e285e05`, la perte silencieuse de MC20-R-1 subsiste : `service.ts:223` (R) appelle toujours `csvBlankTail`, `read.blankTail` n'est lu par personne pour un CSV.** [V] Commande 7 : C2, C2b, C3 acceptés, 4 000 créés, valeur perdue. Le correctif fournit le signal exact ; la levée dans le produit dépend d'une ligne chez R, vérifiée ici seulement par un essai non versionné (commande 8) | **R** : remplacer `csvBlankTail(decoded.text, read, delimiter)` par `read.blankTail` ; supprimer `csvBlankTail` (le typage ne signale pas la fonction inutilisée) ; ajouter à ses tests d'intégration C2b, C3 (`""""`, `";"`) et un cas en CR seul ; corriger la fiche (« même règle pour un CSV »), et noter que MC20-R-2 est levé par la même ligne (C4 accepté) |
| MC20-COORD-CSV-2 | mineur (couverture des tests) | **`csv-fin-vide.test.ts` n'emploie que `;` comme séparateur et aucun blanc hors ASCII** (`cut` à la ligne 9, `parseCsv(…, ';', …)` aux lignes 30, 34, 50, 52). [H, par lecture] Une mutation qui figerait `';'` à la place de `delimiter` dans `blankRest` ne serait pas détectée ; avec un fichier à tabulations, une valeur `;` après la coupe serait alors lue comme un blanc. Non essayé (budget de 6 mutations atteint). [V] Mes essais E2, E3 et l'exhaustif couvrent `,` et tabulation : 0 écart dans le code actuel. Information : le tirage du test prend `seed % k` d'un générateur congruentiel modulo 2^31 (bits de poids faible peu aléatoires) ; il détecte pourtant les 6 mutations | Ajouter au test aléatoire les trois séparateurs et U+00A0, U+FEFF, U+3000, U+200B dans l'alphabet ; tirer `Math.floor(seed / 2^31 × k)` |
| MC20-COORD-CSV-3 | information (coût) | `blankRest` est calculé à **chaque** lecture coupée, même par un appelant qui ne lit pas `blankTail` : connecteur CSV de M (refus de toute façon, `files.ts:139`), et R tant qu'il garde `csvBlankTail` (deux parcours de la fin). [V] Au plus 0,26 à 0,33 s pour 9,5 Mo d'espaces, 0,44 à 0,54 s pour 9,5 M × U+3000 (expression `\s` appelée par caractère) ; 47 à 54 ms pour des LF ; linéaire, rien de gardé. Borne d'entrée 10 Mo (`IMPORT_MAX_BYTES`, `CONNECTOR_MAX_BYTES`) : acceptable | Facultatif : chemin rapide par `charCodeAt` pour l'espace et la tabulation avant l'expression ; ou calcul à la demande (option) |
| MC20-COORD-CSV-4 | information (cas limite, antérieur) | `maxRecords: 0` : `parseCsv` coupe après le **premier** enregistrement (`records.length >= 0`, comportement de `59e0cee`), et `blankTail` porte sur ce qui suit les enregistrements rendus, pas sur ce qui suit les « `maxRecords` premiers ». [V] E2 : `x\n\n`, `maxRecords: 0` → 1 enregistrement, `blankTail` vrai. Aucun appelant ne passe 0 (constantes 10 002) | Facultatif : écrire « après les enregistrements rendus » dans le commentaire, ou refuser `maxRecords < 1` |
| MC20-COORD-CSV-5 | information (vérité du message de commit) | « un caractère après un guillemet fermant » compte comme une valeur : seulement s'il n'est pas blanc (le commentaire de `blankRest` le dit, `csv.ts:146` ; `"" ;` est blanc, [V] E2). « 7 mutations détectées sur 7 » : non rejoué [H] ; mes 6 mutations, différentes, sont détectées | Aucune |

## Mutations

Détecteurs : `tests/unit/csv-fin-vide.test.ts`, `tests/unit/csv.test.ts`. Témoin : 9 réussis. Une exécution par mutation ; `git checkout -- src/core/imports/csv.ts` ; `git diff --quiet` vrai et `git status --untracked-files=no` vide après chacune.

| Mutation | Lieu | Sens du risque | Résultat |
|---|---|---|---|
| MB1 : guillemet jamais refermé admis (`return true`) | `csv.ts:172` | perte (problème non annoncé) | **détectée** (2 tests) |
| MB2 : `"` après un champ fermé vu comme ouvrant (`""""` blanc) | `csv.ts:166` | perte | **détectée** (2 tests) |
| MB3 : contenu entre guillemets jamais examiné (`";"`, `"a"` blancs) | `csv.ts:159` | perte | **détectée** (2 tests) |
| MB4 : CR seul ne remet pas le champ à zéro | `csv.ts:162` | refus en trop | **détectée** (test aléatoire) |
| MB5 : examen commencé un caractère trop loin (`i + 1`) | `csv.ts:127` | perte | **détectée** (3 tests) |
| MB6 : seuls lettres et chiffres comptent comme valeur hors guillemets (`/\w/`) | `csv.ts:170` | perte | **détectée** (2 tests) |

**6 détectées sur 6.** Non essayée : séparateur figé à `;` (MC20-COORD-CSV-2).

## Vérité du compte rendu

Message du commit `e285e05` et commentaires du code.

**Conforme [V] :**
- « parseCsv arrêté par maxRecords porte désormais blankTail quand le reste du texte n'a aucune valeur : blancs, séparateurs, fins de ligne CR, LF, CRLF, champs entre guillemets blancs » ; « un guillemet doublé … ou un guillemet jamais refermé comptent comme une valeur » : exact (point 1, 0 écart sur 14,4 millions de lectures exhaustives et 400 000 tirages).
- « Un seul passage, arrêté à la première valeur » ; « rien n'est gardé en mémoire » (commentaire) : exact (point 2).
- « l'appelant n'a plus à retrouver la fin de ligne lui-même » : exact une fois R branché (point 4).
- « 20 000 textes tirés au hasard comparés à la lecture complète » : exact (`csv-fin-vide.test.ts:45`).
- Commentaire de `BLANK_CHAR` (« mêmes classes WhiteSpace et LineTerminator que `\s` », que `trim`) : exact (E1).
- Heure : commit à 16:22:09Z, après `59e0cee` (16:12:39Z) et après la revue de R (rédigée jusqu'à 16:20Z environ) ; cohérent.

**Imprécis :** « un caractère après un guillemet fermant » (non blanc seulement ; MC20-COORD-CSV-5).

**Non vérifié [H] :** « 7 mutations détectées sur 7 ».

## Verdict : levée sous réserves

Prouvé sur `e285e05` :
- **Le signal est exact** : `blankTail` vaut vrai si et seulement si la lecture complète du même texte ne trouve, après la coupe, que des enregistrements blancs et aucun guillemet jamais refermé ; 0 écart sur 41 cas ciblés (tabulation, virgule, BOM, blancs Unicode, CR seul, CRLF à la coupe, guillemets doublés, champs fermés puis espaces, fin dans un champ ouvert), 400 000 tirages sur trois séparateurs et 14,4 millions de fins énumérées ; `\s` et `trim` identiques sur tout le plan de base.
- **Coût linéaire et borné** : arrêt immédiat à la première valeur (0,9 à 1,6 ms sur 9,5 Mo), au plus 0,54 s pour 9,5 Mo de blancs Unicode, rien de gardé.
- **Compatible** : lecture, coupe, problèmes et tableaux inchangés pour tous les appelants ; typage vert ; 342 tests d'import et de connecteurs réussis ; fusion avec R et M sans conflit.
- **Le remplacement prévu pour R fonctionne** (essai non versionné) : les trois cas de perte de MC20-R-1 sont refusés avec le message exact ; le classeur et les CSV à fin vide légitimes restent acceptés ; MC20-R-2 est levé du même coup.
- 6 mutations sur 6 détectées.

Réserve :
- **MC20-COORD-CSV-1** : à la tête `e285e05`, le produit assemblé perd encore les valeurs des cas C2, C2b et C3, car R appelle toujours `csvBlankTail`. MC20-R-1 ne sera levé dans le produit qu'avec la ligne de R (et ses tests), à vérifier à l'intégration.
- Mineur : MC20-COORD-CSV-2 (tests limités au point-virgule et aux blancs ASCII).
- Informations : MC20-COORD-CSV-3 à 5.

Aucune décision du propriétaire n'est prise ici.

## Suites données par la coordination (2026-10-01)

- **Intégré** (`e285e05` relu, repris à l'identique sur l'assemblage réel en `4da4aa4` : même `git patch-id` ; verdict « levée sous réserves ») : `blankTail` exact (41 cas ciblés, 400 000 textes au hasard, 14,4 millions de fins énumérées), linéaire, sans effet sur les appelants actuels.
- **MC20-COORD-CSV-1 (réserve)** : sans objet dans l'assemblage réel, qui **n'intègre pas** la relance de R (sa règle `csvBlankTail` n'y est pas). À vérifier à l'intégration de R : `read.blankTail` à la place de `csvBlankTail`, fonction retirée, essais C2, C2b, C3 et CR seul ajoutés (demandé à R, LIV-MC20).
- **MC20-COORD-CSV-2 (mineur)** : tests avec la tabulation et la virgule comme séparateurs : au prochain passage de la coordination. MC20-COORD-CSV-3 à -5 : notés (coût d'au plus 0,5 s même quand `blankTail` n'est pas lu ; `maxRecords: 0` inchangé ; message de commit imprécis : « caractère **non blanc** après un guillemet fermant »).
