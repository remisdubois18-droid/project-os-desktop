# Vérification ciblée de levée : chantiers N, P, G et correctifs de la coordination (moment C MC18)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-01, de 12:50 à 13:20 UTC.
- Têtes vérifiées :
  - N `077dead` (12:01:04Z), base `6221106` ;
  - P `e236f71` (11:57:37Z) ;
  - G `041d1e0` (11:59:28Z) ;
  - coordination `db66460` (12:18:27Z), dans l'assemblage d'essai `0f67837` ;
  - coordination `b6eb29a` (12:49:45Z), branche locale `coord-ec58d`, parent `ad77849`, hors de l'assemblage d'essai.

  N, P et G ont chacun un seul commit, et ce commit a pour seul parent `6221106`. Dans `0f67837`, les fichiers des trois chantiers sont identiques à leurs têtes (`git diff <tête> 0f67837 -- <fichiers>` vide).
- Relances lues : `$SP/gen/mc19/liv/{N,P,G}.txt`. Dernière revue de N : `revues/2026-10-01-moment-C-MC15-N.md` (il n'y a pas de revue MC16 ni MC17 pour N). Origine de la demande faite à N : `revues/2026-10-01-moment-C-MC17-S.md` (MC17-S-2). Pour les éléments 3 et 4 : `$SP/gen/mc20/rev-coord.md` (MC18-COORD-1 à -7) et `$SP/gen/mc20/rev-R.md` (MC18-R-1, mesure de 8,3 Mo).
- Worktrees jetables :
  - `$SP/rv19-npg`, détaché sur `0f67837` ;
  - `$SP/rv19-ec58d`, détaché sur `b6eb29a`, puis sur `0f67837` pour la fusion à blanc (annulée ensuite par `git merge --abort`).

  `node_modules` est partagé par lien. Les deux worktrees sont retirés à la fin.
- Écritures : `HOME`, `XDG_*` et `TMPDIR` pointent vers `$SP/gen/mc20/npg-env/`. Exception pour l'e2e : le chemin du socket était trop long, et le parcours a été rejoué avec le dossier temporaire par défaut de `run-e2e.mjs`, qui le retire à la fin ; 3 dossiers `/tmp/pos-*` existaient avant le passage et les 3 mêmes après.

  vitest est lancé avec `--no-cache --configLoader runner`. La construction utilise `rv19-tmp/build-runner.mjs` (`scripts/build.mjs` avec `configLoader: "runner"`). `dist/` et `test-results/` sont supprimés.

  Journaux : `$SP/gen/mc20/rv19-npg-logs/`. Essais et scripts : `$SP/gen/mc20/essais-NPG-COORD.test.ts.txt`.

---

## 1. Chantier N (`077dead`) : MC17-S-2, capture centrée sur le compte rendu

### Commandes et résultats exacts

| Commande | Résultat |
|---|---|
| `git diff --stat 6221106 077dead` | 2 fichiers : `docs/chantiers/N-extensions-code.md` (+17) et `tests/e2e/extensions-applied.spec.ts` (+3). `git diff --stat 6221106 077dead -- src scripts` est **vide** : aucun code du produit n'est modifié |
| `git diff 6221106 077dead -- tests` | Trois lignes ajoutées avant `shot(page, 'extensions-applied-01-activite')` (l. 111) : `await notice.scrollIntoViewIfNeeded();` (l. 109) et `await expect(notice).toBeInViewport({ ratio: 1 });` (l. 110), plus un commentaire. `notice` est le groupe « Écritures appliquées sans confirmation » de la ligne 3 de l'activité, c'est-à-dire l'exécution manuelle qui a appliqué une écriture |
| `df -h /` (19 Go libres), puis `node rv19-tmp/build-runner.mjs` | Construction réussie (`build.log`) |
| `node scripts/run-e2e.mjs tests/e2e/extensions-applied.spec.ts`, avec `TMPDIR` sous `$SP` | Échec **au lancement** : « Socket path too long » (`e2e-N.log`). Ce n'est pas un constat ; parcours rejoué selon les consignes |
| Le même parcours, avec le dossier temporaire par défaut | **3 tests réussis** (12,3 s) (`e2e-N-2.log`) : le parcours réel de l'activité (1,6 s) et les deux tests du harnais d'interface |
| Relecture de la capture produite (`N-capture-apres.png`, 1280 × 813, copiée dans les journaux) | Le **compte rendu entier** est visible : « 1 écriture appliquée sans confirmation par l'exécution du 01/10/2026 12:51 (politique « Appliquer sans confirmation ») … », l'objet « A-1 — Action replanifiée par l'extension (modifié) », le bouton « Voir l'historique du projet » et le rappel réseau (https://api.exemple.org). On voit aussi la ligne « 0 accepté(s) » au-dessus et, en haut, la fin du compte rendu de l'exécution planifiée. Le nom de l'extension, ses permissions et l'avertissement « Aucun environnement isolé » ne sont plus dans le cadre |
| Mutation N1 : `scrollIntoViewIfNeeded` retiré, assertion gardée (`-g "activité :"`) | **Détectée** : `toBeInViewport` échoue avec « viewport ratio 0 » (`e2e-N-mut1.log`). Sans défilement, le compte rendu est entièrement hors de la fenêtre : la capture d'avant ne pouvait donc pas le montrer, et l'assertion protège bien la capture. Fichier restauré, `git status` vide (hors essais) |

### Points de la relance

| Point | État | Preuve |
|---|---|---|
| MC17-S-2 : défiler jusqu'au compte rendu avant la capture « Écritures appliquées sans confirmation » | **fait** | [V] Code de l'e2e, l. 109-111. [V] Parcours réel réussi et capture relue : le compte rendu est entier dans le cadre. [V] Mutation N1 détectée (ratio 0 sans défilement) |
| Fiche : EC-46 fermé noté, MC11-N-4 noté fait | **fait** | [V] Fiche, l. 2193-2194 : « **EC-46** : fermé par la coordination avec sa limite écrite (N-12 ; exécutions antérieures à `extensions.0006` sans nœud). MC11-N-4 noté fait ». Conforme à `ECARTS.md:56` (EC-46 « Fermé le 2026-10-01 », même limite) |
| X4-1 : R-43 inchangée | **fait** | [V] Fiche, l. 2199. Aucun code ni harnais X4 n'est ajouté |
| Aucun code du produit modifié | **vrai** | [V] `git diff --stat 6221106 077dead -- src scripts` vide ; seul un e2e de N change (fichier attribué à N) |
| Commun : fusion de `6221106`, accusé, verify, check-overlaps | **fait** (verify déclaratif) | [V] Parent unique `6221106`. [V] Accusé dans le journal (l. 968 : « 2026-10-01T11:50Z — LIV-20261001-1200-N reçu »). `npm run verify` n'est pas rejoué (consigne). check-overlaps : 0 bloquant selon la coordination |

### Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC18-N-1 | information (pour S et la coordination) | **La nouvelle capture rendra fausse la légende actuelle du guide.** [V] `docs/guide/11-extensions.md:92` et `:94` (dans `0f67837`) disent que le compte rendu est « hors du cadre de la capture » et « (non visible sur la capture) ». Les images de S (`88ddfde`, 12:00:29Z) ont été refaites sur `6221106`, avant le commit de N (12:01:04Z) : l'image du guide est encore l'ancienne. La nouvelle capture montre le compte rendu, mais plus le nom de l'extension, ses permissions ni l'avertissement d'isolation | S refait l'image et réécrit **en même temps** la légende et le texte alternatif. Par exemple : « compte rendu de l'exécution manuelle : objet modifié, lien vers l'historique, rappel réseau » |
| MC18-N-2 | information | La préparation de l'e2e crée encore le backend par `new BackendApp(...)` (l. 26), et non par `env.makeApp(...)` (point 2 du commun). [V] `git log -S` : ces lignes datent de `cd85274` (2026-09-29), avant la règle ; elles ne viennent pas de ce commit. C'est le seul e2e dans ce cas (`grep -rln "new BackendApp" tests/e2e`). Le helper `testEnv()` utilise son propre dossier `pos-test-` alors que l'e2e prépare l'espace dans le bac à sable `s` : l'adaptation n'est pas immédiate | Rien pour ce tour. À la prochaine modification de l'e2e : `testEnv().makeApp({ settingsDir, defaultWorkspacesDir })` |

### Mutations

Une seule mutation, N1, est utile : le seul garde-fou ajouté est l'assertion `toBeInViewport`. Elle est **détectée**.

### Vérité du compte rendu

- [V] Ordre des heures : journal « 11:50Z reçu », puis verify « fini à 12:00:09Z », parcours non root à 12:00:54Z, check-overlaps à 12:00:58Z et commit à 12:01:04Z. Tout précède le commit.

  La durée de verify, environ 9 min, est la même que celle de la coordination sur `6221106` (« de 11:36Z à 11:45Z », `LIVRAISONS.md:1319`).
- [V] Nombres : « 2268 tests réussis, 30 ignorés ; 93 e2e réussis, 1 ignoré » est identique au verify de la coordination sur `6221106` (`LIVRAISONS.md:1319`). N n'ajoute aucun test (un e2e modifié, toujours 3 tests).
- [V] « vérifie qu'il est **entièrement** dans la fenêtre (`toBeInViewport({ ratio: 1 })`) … compte rendu, objet modifié, lien … et rappel réseau visibles (capture relue) » : exact (capture relue par le relecteur).

  « Le compte rendu de la planifiée n'est visible qu'en partie (au-dessus) » : exact.
- [V] « S refait l'image du guide » : c'est la suite attendue. Elle n'est pas encore faite (MC18-N-1).

### Verdict : levée

MC17-S-2 est fait et prouvé : parcours réel réussi, capture relue, assertion de cadrage détectée par mutation. La fiche est exacte : EC-46 fermé, MC11-N-4 et R-43 notés. Aucun code du produit n'est modifié. Reste une information pour S : légende et image à refaire ensemble (MC18-N-1).

---

## 2. Chantiers P (`e236f71`) et G (`041d1e0`) : fiches seules

### Commandes et résultats exacts

| Commande | Résultat |
|---|---|
| `git diff --stat 6221106 e236f71` ; `git diff --stat 6221106 e236f71 -- src tests scripts` | `docs/chantiers/P-equipe.md` seul (+9, −2) ; **vide** pour le code et les tests |
| `git diff --stat 6221106 041d1e0` ; `git diff --stat 6221106 041d1e0 -- src tests scripts` | `docs/chantiers/G-studio-2.md` seul (+1) ; **vide** pour le code et les tests |
| `git log --format='%h %P'` | Chaque commit a pour seul parent `6221106` (avance rapide, comme le disent les deux fiches) |
| `git diff --stat 79f6d36 6221106 -- <fichiers attribués à G>` | Seule la fiche G change (+1 ligne : l'accusé précédent de G, `f1ed401`). L'assemblage n'a modifié **aucun fichier de G** |
| `git diff --stat e236f71 0f67837 -- docs/chantiers/P-equipe.md` ; idem pour G | Vides : fiches intactes dans l'assemblage d'essai |
| `git ls-tree -r --name-only 6221106 tests` (fichiers inclus par `vitest.config.ts`) | 202 fichiers `tests/{unit,unit-web,integration}/**/*.test.ts` |

### Points de la relance

| Point | État | Preuve |
|---|---|---|
| P : P-8 passée « répondue » | **fait** | [V] `P-equipe.md:107` : « Statut : répondue ». « Réponse en vigueur » (l. 117) : `shell.copySecret` et `shell.clearCopiedSecret` (coordination, `ad21cb0`, choix réversible ; LIV-20261001-1200-P), avec le bouton à remettre seulement après la levée de MC17-P8-1, P8-2 et P8-4, « sur nouvel avis ». C'est fidèle à la relance |
| P : bouton « Copier le jeton » non rebranché | **vrai** | [V] Aucun fichier de code modifié. [V] `grep -rln copySecret src tests` sur `0f67837` : aucun appelant chez P (seuls le contrat, le module `shell`, `main.ts`, `shell-handlers.ts`, le catalogue des droits de K et les tests). La fiche, l. 164, dit toujours « aucun bouton de copie », ce qui est exact |
| P : accusé, fusion, verify, check-overlaps | **fait** (verify déclaratif) | [V] Journal, l. 285-291 : « 11:48Z … LIV-20261001-1200-P reçu (déclencheur à 11:47:44Z) ; assemblage fusionné (avance rapide) … Aucun changement de code ». Le « Reste » est exact : rebrancher le bouton sur nouvel avis ; recette Windows |
| G : aucune relance ; accusé, fusion, disponible | **fait** | [V] `G-studio-2.md:359` : « 11:50 — LIV-20261001-1200-G reçu (aucune relance ; pas de revue MC17 propre à G, aucun fichier de G modifié) ; fusion de `6221106` ; disponible ». Chaque affirmation est vérifiée : il n'existe pas de `…MC17-G.md` dans `revues/`, aucun fichier de G n'est touché et le parent est `6221106` |
| Aucun fichier du produit modifié (P et G) | **vrai** | [V] Diffs ci-dessus |

### Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC18-P-1 | information | Depuis la vérification `rev-coord.md` (`7a21786`, intégrée dans `0f67837`), MC17-P8-1, P8-2 et P8-4 sont levées. La « Réponse en vigueur » de P-8 reste exacte : P attend un « nouvel avis » de la coordination, qui ne lui a pas encore été envoyé. Le compte rendu de P omet « 1 ignoré » pour les e2e (93 réussis, 1 ignoré chez la coordination) : détail sans conséquence | Coordination : envoyer l'avis prévu quand elle le jugera bon (et avec lui MC18-COORD-5 : les comptes autres que l'administrateur restent refusés tant que K n'a pas tranché) |
| MC18-G-1 | information | « 201 fichiers / 2268 tests Vitest » : l'arbre contient 202 fichiers inclus. [H] L'un d'eux est entièrement ignoré : vitest affiche alors « 201 passed \| 1 skipped ». C'est cohérent avec les comptes rendus précédents de G (197 pour 198 fichiers sur `79f6d36`). Non vérifiable sans verify | — |

### Mutations

Sans objet : aucun garde-fou exécutable n'est ajouté (fiches seules).

### Vérité du compte rendu

- P : accusé à 11:48Z (déclencheur à 11:47:44Z, après `6221106` à 11:45:56Z), verify « terminé à 11:57Z », commit à 11:57:37Z. Ordre cohérent ; environ 9 min de verify, comme pour la coordination. Nombres identiques au verify de la coordination [V `LIVRAISONS.md:1319`].
- G : accusé à 11:50, verify « à 11:59 UTC », commit à 11:59:28Z. Ordre cohérent. Nombres : 2268 tests et 93 e2e, identiques [V] ; 201 fichiers [H, MC18-G-1].

### Verdict : P levée ; G levée

P : P-8 est passée « répondue » avec une réponse en vigueur fidèle à la relance, le bouton n'est pas rebranché et aucun code n'est modifié. G : accusé exact, aucune relance, aucun fichier du produit modifié.

---

## 3. Coordination `db66460` (dans `0f67837`) : MC18-COORD-2, -3, -4

### Commandes et résultats exacts

| Commande | Résultat |
|---|---|
| `git show db66460 --stat` | 4 fichiers : `csv.ts` (1 ligne), `secret-clipboard.ts` (+12, −4), `csv-tableau-borne.test.ts` (2 lignes), `secret-clipboard.test.ts` (+35). Parent `5e3c24c`. Dans `0f67837`, ces 4 fichiers sont identiques à `db66460` |
| Lecture : `secret-clipboard.ts:67-86` | Chaque presse-papiers est examiné dans un `try` ; l'erreur est gardée par `failure ??= { error }` (l. 81) puis relancée après la boucle (`if (failure) throw failure.error;`, l. 84). `owned` est oublié avant la boucle : aucun nouvel essai. `copy()` (l. 49) et `clearIfOwned()` (l. 68) appellent `cancelTimer()` |
| `npx vitest run tests/unit/rv19-coord-essai.test.ts tests/unit/secret-clipboard.test.ts tests/unit/csv-tableau-borne.test.ts` | **3 fichiers, 26 tests réussis** : 9 essais du relecteur, 11 tests du presse-papiers et 6 du CSV (`vitest-coord.log`) |
| — E1 : minuterie de 60 s, presse-papiers en échec | La sélection est vidée (1 effacement) ; **aucun rejet de promesse non traité** (écoute de `unhandledRejection`) ; `holdsSecret` vaut `false` |
| — E2 : fermeture (`deferQuitForSecret`), presse-papiers en échec | Sélection vidée, arrêt relancé **une fois**, minuterie de 2 s annulée |
| — E3 : sélection en échec, presse-papiers contenant le secret | Presse-papiers vidé ; l'erreur de la sélection est rendue |
| — E4 : les deux lectures en échec | **La première erreur** est rendue (« première ») ; la sélection est quand même lue |
| — E5 : `clear()` qui lève | La sélection est quand même vidée ; l'erreur est rendue |
| — E6 : `throw undefined` | Le rejet a bien lieu (`failure ??= { error }` enveloppe l'erreur) ; sélection vidée |
| — E7 : gestionnaire `shell.clearCopiedSecret` réel (`createShellHandlers`) | L'erreur remonte avec son seul message, **sans le secret** ; sélection vidée |
| — E8 : seconde copie | Une seule minuterie reste, et elle efface bien le **second** secret |
| — E9 : messages de `csv.ts` | « 1 234 colonnes » et « 10 001 lignes … 5 000 000 cellules », séparés par U+202F ; **aucune espace ordinaire entre deux chiffres** (`/\d \d/` faux). `(5000000).toLocaleString('fr-FR')` vaut bien `5 000 000` sous Node |
| Recherche des dépendances à l'ancienne espace : `grep -rnP "colonnes : la limite\|soit plus de\|trop grand pour être lu\|Découpez-le\|cellules\|TABLE_MAX_C"` puis `grep -rnP "\d[ \x{202f}\x{a0}.]\d{3}.{0,40}(colonnes\|lignes\|cellules)\|limite est de"` sur `tests/`, `src/` (y compris `src/renderer`), `tests/e2e`, `tests/qualite`, `tests/security` et `docs/guide`, dans `0f67837` | Les deux messages de `csv.ts` ne sont cités que par `csv-tableau-borne.test.ts`, mis à jour. Les autres cas ne dépendent pas de l'espace : `connectors-guards.test.ts:31` (M) attend « compte 501 colonnes : la limite est de 500 », sans séparateur ; `connectors-guards.test.ts:23` (M) vise un message de `files.ts`, avec `100\s000` (`\s` accepte U+202F) ; `imports-bornes-csv.test.ts:39, 57, 69` (R) visent les messages de `service.ts` (« 5000 », sans séparateur) ; `formats-*` visent les messages de L (motif `.`). Aucun e2e, aucun écran, aucune page du guide ne cite ces messages |
| `npx vitest run` sur les 22 fichiers `tests/{unit,integration}/*{csv,import,connector,xlsx}*` de `0f67837` (liste : `fichiers-csv-import-connecteurs.txt`) | **22 fichiers, 286 tests réussis** (`vitest-csv-import-conn.log`), dont `imports-bornes-csv.test.ts` (R) et `connectors-guards.test.ts` (M) |
| `python3 rv19-tmp/mut-coord.py essais` (8 mutations ; test versionné concerné, puis essais du relecteur) | **7 détectées sur 8** par les tests versionnés ; les 8 le sont par les essais. `git diff --quiet` est vrai après chacune (`mutations-coord.log`) |
| `grep -rln "copySecret\|clearCopiedSecret\|deferQuitForSecret" tests` ; `docs/CONTRACTS.md:353` | Aucun test n'importe `main.ts` et aucun e2e n'appelle `copySecret`. `CONTRACTS.md:353` décrit toujours `text` (MC18-COORD-1, hors de cette demande) |

### Points vérifiés

| Point | État | Preuve |
|---|---|---|
| MC18-COORD-2 : une lecture du presse-papiers en échec n'empêche plus d'examiner et de vider la sélection ; la première erreur est rendue ensuite | **fait** | [V code] l. 76-84. [V] Test versionné l. 196 ; essais E1 (minuterie, sans rejet non traité), E2 (fermeture), E3 (cas inverse), E4 (première erreur), E5 (`clear` qui lève), E6, E7 (gestionnaire réel, message sans le secret). [V] Mutations C1, C2, C4 et C8 détectées. Limite : « première erreur » n'est gardé que par un essai (C3, MC18-COORD-8). [H] Une lecture qui **ne se termine jamais** sur le presse-papiers bloque toujours l'examen de la sélection (boucle séquentielle) ; la fermeture reste bornée à 2 s. Cas hors de la demande |
| MC18-COORD-3 : tests de la minuterie annulée et de la lecture en échec | **fait en partie** | [V] Test de la seconde copie (l. 209), avec un faux minuteur à plusieurs entrées ; C5 et C6 détectées. Test de la lecture en échec : voir ci-dessus. **Reste** la première moitié de MC18-COORD-3 : le câblage de `will-quit` dans `main.ts:208` n'a ni test versionné ni e2e. Le message du commit ne prétend pas l'avoir fait |
| MC18-COORD-4 : U+202F dans les nombres de `csv.ts` (et tests) ; aucun autre test ou chantier ne dépend de l'ancienne espace | **fait** (dans le périmètre de `csv.ts`) | [V] `csv.ts:180` ; test mis à jour ; E9 ; C7 détectée. [V] Aucune dépendance (recherche ci-dessus ; 22 fichiers et 286 tests verts, dont ceux de R et M). Le message de M (`files.ts`, `toLocaleString`) et celui de `xlsx.ts:232` (`toLocaleString`) emploient désormais **la même** espace que `csv.ts`. L'autre moitié de la correction proposée (une seule fonction pour `xlsx.ts`, `plan.ts` et `service.ts`) n'est pas faite (MC18-COORD-9) |

### Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC18-COORD-8 | mineur (tests) | **« La première erreur est rendue » n'est gardé par aucun test versionné.** [V] La mutation C3 (`failure = { error }`, c'est-à-dire la dernière erreur) passe les 11 tests ; l'essai E4 la détecte. Le test versionné ne fait échouer qu'une lecture | Ajouter au test l. 196 un cas où les deux lectures échouent avec des messages distincts (essai E4) |
| MC18-COORD-9 | information (libellés, suite de MC18-COORD-4) | **L'écriture des nombres reste double dans le parcours d'import.** U+202F dans `csv.ts`, `xlsx.ts` et `connectors/files.ts` (M) ; aucun séparateur dans `plan.ts:101` (« 200000 lignes : la limite est de 5000 ») ni dans `service.ts:260, 332` (R : « plus de 5000 lignes … la limite est de 5000 »), et les tests de R figent « 5000 ». Dans `csv.ts:214`, « ligne ${header.line} » n'est pas formaté (sans effet sous 1 000) | Si on le veut : exporter `num` (ou un équivalent du noyau) et demander à R de l'employer dans `service.ts` (ses tests changeront) ; `plan.ts` relève du noyau |
| MC18-COORD-10 | information (vérité du compte rendu) | « 20 tests ciblés verts » n'est pas vérifiable tel quel : les deux fichiers touchés comptent 11 + 6 = 17 tests. « 3 mutations détectées » : les 3 visées (isolation, minuterie, espace) correspondent à C1, C5 et C7, détectées ici aussi | Nommer les fichiers lancés (déjà demandé par MC18-COORD-7) |

### Mutations

Huit mutations, faites dans `$SP/rv19-npg` ; seul le test versionné concerné est lancé (`secret-clipboard.test.ts` ou `csv-tableau-borne.test.ts`). Restauration par `git checkout --`, puis `git diff --quiet` vérifié.

| Mutation | Résultat (tests versionnés) | Essais du relecteur |
|---|---|---|
| C1 isolation retirée (`throw error` dans le `catch`) | **détectée** (test MC18-COORD-2) | 6 échecs |
| C2 erreur avalée (pas de relance) | **détectée** | 5 échecs |
| C3 dernière erreur au lieu de la première | **non détectée** (11 sur 11 réussis) | détectée (E4) |
| C4 `break` après une erreur | **détectée** | 6 échecs |
| C5 `copy()` sans `cancelTimer()` | **détectée** (test MC18-COORD-3) | détectée (E8) |
| C6 `cancelTimer()` sans `clearTimeout` | **détectée** (2 tests) | détectée |
| C7 espace ordinaire (retour à `5e3c24c`) | **détectée** (`csv-tableau-borne`) | détectée (E9) |
| C8 secret gardé après un échec (nouvel essai possible) | **détectée** (`holdsSecret`) | détectée |

### Vérité du message de commit

- « une lecture du presse-papiers qui échoue n'empêche plus d'examiner et de vider la sélection primaire ; la première erreur est rendue ensuite » : [V] exact (E1 à E7).
- « test de la minuterie annulée par une seconde copie » : [V] exact (C5 détectée).
- « nombres des messages de csv.ts séparés par une espace fine insécable (U+202F, comme toLocaleString fr-FR) » : [V] exact.
- « 20 tests ciblés verts ; 3 mutations détectées » : nombre de tests non vérifiable tel quel (MC18-COORD-10).

### Verdict : levée sous réserves

**MC18-COORD-2 levée** : examen des deux presse-papiers isolé, sur les trois chemins (demande, délai, fermeture), sans rejet non traité ni fuite du secret. **MC18-COORD-4 levée** dans le périmètre de `csv.ts` : aucune dépendance à l'ancienne espace, ni chez R ni chez M ni ailleurs (22 fichiers, 286 tests verts). **MC18-COORD-3 levée en partie** : le test de la minuterie est fait, mais le câblage de `main.ts` reste sans test. Réserves mineures : MC18-COORD-8 (première erreur non gardée) et le reste de MC18-COORD-3. Rien n'est bloquant.

---

## 4. Coordination `b6eb29a` (branche `coord-ec58d`, hors assemblage) : `readSheet(..., { maxRows })`

### Commandes et résultats exacts

| Commande | Résultat |
|---|---|
| `git show b6eb29a --stat` | `src/core/imports/xlsx.ts` (+50, −5) et `tests/unit/xlsx-lignes-bornees.test.ts` (nouveau, 78 lignes). **Aucun appelant modifié** : à `0f67837`, `service.ts:300` (R) et `connectors/files.ts:187` (M) appellent encore `readSheet` sans `maxRows` |
| Lecture : `xlsx.ts:175-196` (`ROW_START`, `cutSheetXml`) et `:205-287` (`readSheet`) | Fonctionnement de la coupe :<br>1. Retrait de la déclaration (l. 186).<br>2. Refus de couper (`null`) si `<!` ou `<?` apparaît ensuite (l. 187).<br>3. Comptage des balises ouvrantes `<(préfixe:)?row[\s/>]` dans **tout** le texte (l. 188 à 190).<br>4. Coupe avant la balise numéro `maxRows + 1`, puis `</sheetData></racine>`, avec les préfixes lus dans le texte (l. 195).<br>5. Refus de couper si `sheetData` se trouve après la ligne visée (l. 194).<br>Repli (l. 232) : lecture complète arrêtée à `maxRows` enregistrements. Dans les deux cas, `truncated` est signalé. Chaque élément `row` donne un enregistrement (aucun `continue` dans la boucle) : les deux chemins comptent la même chose |
| `npx vitest run tests/unit/xlsx-lignes-bornees.test.ts` (à `b6eb29a`) | **4 tests réussis** (différentiel 31 ms ; coupe non sûre 2 ms ; 1,1 million de lignes, sans préfixe puis avec préfixe : 1 629 et 1 411 ms au total, construction de la chaîne comprise) (`vitest-xlsx-bornees.log`) |
| `npx vitest run tests/unit/rv19-xlsx-essai.test.ts`, avec `RV19_OUT` (essais ; `parseXml` observé par `vi.mock` pour récupérer le texte réellement analysé) | **13 tests réussis**, détail ci-dessous (`vitest-xlsx-essai.log`) |
| — X1 : différentiel aléatoire, 3 000 feuilles | Préfixes `''`, `x`, `ss`, `a.b` et `_p` ; avec ou sans BOM et déclaration ; lignes auto-fermées (`<row/>`, `<row r="n"\n/>`) ; attributs `r` absents ; **numéros de ligne sautés** (jusqu'à 50) ; `&lt;row`, `&#60;row`, `]]&gt;` et `--&gt;` dans le texte ; attribut `foo="a>b"` ; références illisibles et textes partagés introuvables (problèmes signalés) ; `mergeCells`, `rowBreaks`, `colBreaks` et `brk` après `sheetData` ; `</sheetData\n>` ; `sheetData` auto-fermé ; bornes de 0 à n + 2. **Résultat identique** à la lecture complète tronquée (enregistrements, problèmes et signal) dans les 3 000 cas, dont 1 000 coupes au moins |
| `python3` (`xml.etree.ElementTree.fromstring`, expat strict, espaces de noms) sur 400 textes coupés réellement passés à `parseXml` | **400 sur 400 bien formés** |
| — S1 : commentaire dans une cellule, CDATA contenant `<row r="2">…</row>`, instruction `<?pi <row r="2"?>` dans `sheetData` | **Aucune coupe** : le texte analysé est le texte d'origine (vérifié), et le résultat est identique pour les bornes 0 à 3 |
| — S2 : `<row` dans une valeur d'attribut | XML mal formé, **refusé dans les deux lectures** (l'analyseur refuse `<` dans un attribut : `ATTR_RE "[^"<]*"`) |
| — S3 : `&lt;row r="2"&gt;`, `&#60;row` et `&#x3C;row` dans le texte | Jamais pris pour une ligne ; résultat identique |
| — S4 : `DOCTYPE` avec entité `<row/>` | Refusé de la même façon dans les deux lectures (règle `<!`, puis analyseur sans DTD) |
| — S5 : élément `row` d'un autre espace de noms **après** `</sheetData>` (fichier fabriqué), 2 lignes, borne de 2 | Lecture complète : 2 lignes. **Lecture bornée : « Balise fermante inattendue </sheetData> (position 237) »** |
| — S6 : `<row/>` après la racine (fichier fabriqué) | Même erreur pour la lecture bornée ; la lecture complète réussit |
| — S7 : sans déclaration, `<?xml-stylesheet href="<row r='0'>"?>` en tête (fichier fabriqué) | L'expression de la déclaration (`<\?xml[^?]*\?>`) prend cette instruction pour la déclaration et compte son `<row` : avec la borne 3 sur une feuille de 3 lignes, **2 lignes et `truncated: true`** (au lieu de 3 lignes sans signal) |
| — S8 : `sheetData` dans un élément intermédiaire (fichier fabriqué) | Lecture bornée : « Balise fermante inattendue </worksheet> » ; la lecture complète réussit |
| — S9 : préfixe `x:` sur la racine et espace de noms par défaut redéclaré sur `sheetData` | Résultat identique (chaque balise fermante reprend son propre préfixe) |
| — S10 : `maxRows` vaut `NaN`, −1 ou 1,5 | `NaN` : la coupe donne 0 ligne, le repli 4. 1,5 : la coupe donne 1 ligne, le repli 2. −1 : 0 dans les deux cas. Valeurs hors domaine (les appelants passent des entiers) |
| `npx vitest run … -t "contrôles"` (S11 et S12 : contrôles de formulaire d'Excel 2010+, `<controls><mc:AlternateContent>…<control><controlPr><anchor><from><xdr:row>…` **après** `sheetData`, 2 `xdr:row` par contrôle) | **S11** : 3 lignes et 1 case à cocher. Sans borne : 3 lignes. Borne 2 : 2 lignes, `truncated`. **Bornes 3 et 4 : « Balise fermante inattendue </sheetData> »**. Borne 5 : 3 lignes. **S12** : avec la borne de R (10 002) et 50 contrôles : 10 002 lignes → **erreur** ; 9 950 lignes → **erreur** ; 9 902 lignes → 9 902 lignes (`vitest-xlsx-essai-ctrl.log`). Voir MC18-XLSX-1 |
| Correctif proposé, essayé puis retiré (`git checkout --`) : compter seulement entre `<sheetData` et `</sheetData` (`correctif-propose-xlsx.diff`) | **19 tests réussis** (4 versionnés et 15 essais). S5, S6, S7, S11 et S12 sont corrigés ; X1 reste identique ; S8 (imbrication fabriquée) n'est pas couvert (`vitest-xlsx-correctif-propose.log`) |
| Coût, mesuré par `node --expose-gc rv19-tmp/mesure.mjs` (esbuild, processus séparés ; 1 000 000 de lignes avec un texte en ligne, chaîne de 83,7 M caractères ; 99,7 M avec le préfixe `x:`) | **Avec la borne de 10 002** : **299 ms**, tas +111 Mo, RSS maximal +39 Mo ; avec préfixe : 306 ms, tas +129 Mo. **Sans borne** : **7 011 ms**, tas **+2 000 Mo**, RSS maximal **+1 485 Mo** ; avec préfixe : 7 845 ms, +2 059 Mo. Borne de 100 000 (celle de M) : 857 ms, tas +210 Mo. Feuille de 10 000 lignes (sous la borne, aucune coupe) : 151 ms contre 111 ms sans borne, soit un surcoût de balayage de l'ordre de 40 ms sur une seule mesure (`mesure-xlsx.jsonl`). Gain : × 23 en temps, environ × 18 en tas |
| `python3 rv19-tmp/mut-xlsx.py` (8 mutations ; seul `xlsx-lignes-bornees.test.ts` est lancé) | **8 détectées sur 8** ; `git diff --quiet` est vrai après chacune (`mutations-xlsx.log`) |
| Fusion à blanc : `git checkout --detach 0f67837 && git merge --no-commit --no-ff b6eb29a` | « Automatic merge went well » : **aucun conflit**. `xlsx.ts` est identique à celui de `b6eb29a` (l'assemblage ne touche pas `xlsx.ts` depuis `ad77849`) ; le test est ajouté |
| `npx vitest run` sur 52 fichiers de l'arbre fusionné (tous les fichiers qui citent `xlsx` ou `readSheet`, plus `*{import,connector,csv}*` ; liste : `fichiers-xlsx-fusion.txt`) | **52 fichiers, 756 tests réussis, 25 ignorés**. Sont compris les tests XLSX de R (`imports-bornes-csv.test.ts` : feuille de 5 001 lignes refusée, 5 000 acceptées) et de M (`connectors-guards.test.ts` : classeur de 100 001 lignes refusé), ainsi que `imports*`, `connectors*`, `formats-robustesse*` et `xlsx-lignes-bornees` (`vitest-xlsx-fusion.log`) |
| `npm run typecheck` sur l'arbre fusionné | Code 0 (`typecheck-fusion.log`) |
| `git merge --abort` | Arbre revenu à l'état d'origine ; `git status` sans fichier suivi modifié |

### Points vérifiés

| Point | État | Preuve |
|---|---|---|
| Exactitude : résultat identique à la lecture complète tronquée | **fait sur les feuilles conformes** | [V] Test versionné, puis X1 (3 000 feuilles aléatoires : préfixes, lignes auto-fermées, `rowBreaks`, numéros sautés, BOM, `r` absents, problèmes), puis S3 et S9. **Sauf** dans deux cas : les éléments `row` situés hors de `sheetData`, ce qui arrive dans un vrai classeur Excel avec contrôles ou objets ancrés (MC18-XLSX-1), et des fichiers fabriqués (MC18-XLSX-2) |
| Sûreté de la coupe quand « <row » apparaît comme texte | **fait** | [V] Commentaire, CDATA, instruction et DTD : aucune coupe (S1, S4). Valeur d'attribut : impossible en XML bien formé, et refusée par l'analyseur dans les deux lectures (S2). Texte échappé : jamais compté (S3, X1). [V code] En dehors de `<!` et `<?`, tout `<` littéral ouvre une balise ; la règle de la l. 187 suffit donc. Limite : la déclaration est reconnue par `<\?xml[^?]*\?>`, qui accepte aussi `<?xml-stylesheet …?>` en tête d'un fichier sans déclaration (S7, fichier fabriqué) |
| XML bien formé après la coupe | **fait sur les feuilles conformes** | [V] 400 textes coupés sur 400 acceptés par expat. **Mal formé** quand la ligne visée se trouve après `</sheetData>` (S5, S6, S11, S12) ou que `sheetData` est imbriqué (S8) : l'analyseur rend alors « Balise fermante inattendue » |
| Repli correct | **fait** | [V] S1 (texte d'origine analysé, même résultat et même signal). Mutation XM4 détectée. Différence seulement pour un `maxRows` non entier (S10, sans appelant) |
| Coût | **fait** | [V] 1 M de lignes : 7,0 s et +2 Go sans borne ; 0,3 s et +111 Mo de tas avec la borne de 10 002. C'est cohérent avec la mesure de MC18-R-1 (6,3 s et +1 Go dans l'application réelle). [V] Le texte de la feuille est copié en entier une fois (`body`, l. 186) : environ +84 Mo transitoires (MC18-XLSX-3) |
| Tests `xlsx-lignes-bornees.test.ts` et mutations | **fait** | [V] 4 tests sur 4 ; 8 mutations sur 8 détectées. XM3 (préfixe ignoré) et XM8 (déclaration non retirée) ne le sont **que par la durée** : 4,2 s et 3,7 s contre un seuil de 1,5 s ; la lecture bornée normale prend environ 0,3 s, d'où une marge de × 5 |
| Fusion à blanc sur `0f67837` | **fait** | [V] Aucun conflit ; typage vert ; 52 fichiers XLSX, import et connecteurs verts, dont ceux de R et de M |
| MC18-R-1 et MC18-M-1 | **non levées à ce stade** | [V] Aucun appelant n'emploie `maxRows` : `service.ts:300` (R) et `files.ts:187` (M) lisent toujours la feuille entière. Le message du commit le dit (« À employer par R … et M ») |

### Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC18-XLSX-1 | **réserve** (bloquante pour l'emploi par R et M ; pas pour intégrer `b6eb29a` seul, qui n'a pas d'appelant) | **Les éléments `row` situés hors de `sheetData` sont comptés.** C'est le cas des `xdr:row` des ancres de contrôles de formulaire et d'objets OLE, qu'Excel écrit après `sheetData`. La coupe tombe alors après `</sheetData>`, et le texte reçoit `</sheetData></worksheet>` de trop : XML mal formé. [V] S11 : 3 lignes et 1 case à cocher ; les bornes 3 et 4 donnent « Balise fermante inattendue </sheetData> ». [V] S12 : avec la borne de R (10 002) et 50 contrôles, une feuille de 9 950 ou de 10 002 lignes échoue, alors que la lecture complète réussit. Fenêtre touchée : nombre de lignes compris entre `maxRows − 2 × (contrôles + objets)` et `maxRows`, ce qui est étroit mais réel. Une fois l'option branchée, R et M rendraient « Ce fichier n'est pas un classeur XLSX lisible (archive endommagée, protégée par mot de passe ou d'un autre format) » (`service.ts:268`, `files.ts:137`), message faux pour un fichier valable. Chez M, le fichier serait même refusé alors qu'il respecte la borne. [V code] l. 188-190 : `ROW_START.lastIndex = 0` et comptage dans tout le texte | Compter seulement les balises situées entre `<sheetData` et le premier `</sheetData` qui suit (`ROW_START.lastIndex = data.index` ; arrêt quand `m.index` dépasse la fin de `sheetData` ; aucune coupe si `sheetData` est auto-fermé). Essayé par le relecteur (`correctif-propose-xlsx.diff`, 6 lignes) : 19 tests sur 19 ; S5, S6, S7, S11 et S12 corrigés ; X1 inchangé. Ajouter S11 au test versionné. À faire **avant** de demander l'emploi à R et M |
| MC18-XLSX-2 | information (fichiers fabriqués) | (1) Sans déclaration, une instruction en tête qui commence par `<?xml` (`<?xml-stylesheet`) est prise pour la déclaration, et un `<row` qu'elle contient est compté : une ligne de moins, et `truncated` à tort (S7). La correction de MC18-XLSX-1 règle ce cas. (2) `sheetData` imbriqué dans un élément intermédiaire : la coupe ne referme pas cet élément (S8) ; la lecture complète réussit. (3) `maxRows` non entier ou `NaN` : la coupe et le repli divergent (S10) | (1) `<\?xml\s[^?]*\?>`. (2) Si `sheetData` n'est pas un enfant direct de la racine, ne pas couper (comparer la profondeur, ou vérifier que la racine précède immédiatement `sheetData`, aux éléments vides près). (3) `Number.isInteger(maxRows) && maxRows >= 0`, sinon ignorer l'option |
| MC18-XLSX-3 | information (coût) | `body = xml.replace(…)` (l. 186) copie toute la chaîne (environ +84 Mo pour une feuille de 84 M de caractères ; tas +111 Mo mesuré avec la borne), puis deux `includes` la parcourent en entier. La coupe reste × 23 plus rapide que la lecture complète. Une feuille avec un commentaire après un million de lignes retombe sur la lecture complète (7 s, +2 Go), ce qui est écrit dans le commentaire du code ; Excel n'écrit pas de commentaires | Travailler par positions : calculer la fin de la déclaration, puis `xml.indexOf('<!', start)` et `xml.indexOf('<?', start)`, sans copie |
| MC18-XLSX-4 | information (vérité du compte rendu) | « 28 fichiers de tests XLSX, import et connecteurs verts (475 réussis, 21 ignorés) » n'est pas reproductible tel quel : les jeux évidents donnent 19 fichiers et 269 tests (`*{xlsx,import,connector}*`), 23 ou 26 fichiers. « 5 mutations détectées » : le relecteur en détecte 8 sur 8. « 1,1 million de lignes en moins de 1,5 s » et « plus d'un gigaoctet et plusieurs secondes » : [V] exacts | Nommer les fichiers lancés (MC18-COORD-7) |

### Mutations

Huit mutations, faites dans `$SP/rv19-ec58d` (à `b6eb29a`) ; seul `xlsx-lignes-bornees.test.ts` est lancé. Restauration par `git checkout --`, puis `git diff --quiet` vérifié.

| Mutation | Résultat |
|---|---|
| XM1 garde « coupe sûre » (`<!`, `<?`) retirée | **détectée** (test de la coupe non sûre : 3 lignes au lieu de 4) |
| XM2 garde réduite à `<!` (instructions permises) | **détectée** |
| XM3 préfixe d'espace de noms ignoré par le comptage | **détectée par la durée seulement** (4 206 ms pour un seuil de 1 500) |
| XM4 borne du repli retirée | **détectée** (9 lignes au lieu de 4) |
| XM5 coupe décalée d'une ligne (`<` au lieu de `<=`) | **détectée** (3 tests) |
| XM6 `truncated` signalé même sans coupe | **détectée** |
| XM7 `<row` sans délimiteur (compte `<rowBreaks>`) | **détectée** |
| XM8 déclaration non retirée (coupe toujours refusée) | **détectée par la durée seulement** (3 673 et 2 920 ms) |

### Vérité du message de commit

- « coupe le texte de la feuille avant l'élément row numéro maxRows + 1, puis referme sheetData et la racine » : [V] exact. Le comptage porte toutefois sur tout le texte, pas seulement sur `sheetData` (MC18-XLSX-1).
- « Coupe seulement si elle est sûre (aucune section <! ni instruction <? après la déclaration) ; sinon lecture complète bornée …, même résultat » : [V] exact (S1, S4).
- « Signal truncated comme parseCsv » : [V] exact.
- « 4 tests », « 1,1 million de lignes en moins de 1,5 s avec et sans préfixe » : [V] exact.
- « 5 mutations détectées », « 28 fichiers … (475 réussis, 21 ignorés) » : voir MC18-XLSX-4.
- « À employer par R … et M » : [V] exact. Rien n'est encore branché.

### Verdict : levée sous réserves (pour la fonction) ; MC18-R-1 et MC18-M-1 restent ouvertes

Sur les feuilles conformes, `readSheet(…, { maxRows })` est exact, sûr vis-à-vis du texte et bien formé après la coupe ; le repli est correct. Le coût passe de 7 s et +2 Go à 0,3 s et +0,1 Go pour un million de lignes. Les mutations sont toutes détectées, et `b6eb29a` s'applique sans conflit sur `0f67837` : typage vert, tests XLSX de R et M verts.

**Réserve MC18-XLSX-1**, à corriger **avant** de demander l'emploi à R et M : un vrai classeur Excel avec contrôles ou objets ancrés, dont le nombre de lignes est proche de la borne, serait refusé comme « classeur illisible ». Le correctif proposé a été essayé et vérifié par le relecteur. MC18-R-1 et MC18-M-1 ne seront levées que lorsque R (`service.ts`) et M (`files.ts`) emploieront l'option et refuseront sur `truncated`.

---

## Suites données par la coordination (2026-10-01)

- **N** (`077dead`, levée), **P** (`e236f71`, levée), **G** (`041d1e0`, levée) : intégrés. MC18-N-1 : la légende et le texte alternatif de `docs/guide/11-extensions.md` (l. 92, 94) sont à reprendre par S avec l'image (demandé à S). MC18-N-2 : demande à N (préparation de l'e2e par `env.makeApp`). MC18-P-1 : P branchera « Copier le jeton » (demandé dans les livraisons de ce moment C). MC18-G-1 : noté.
- **Coordination `db66460`** (levée sous réserves mineures) : intégré. MC18-COORD-8 (test de « la première erreur est rendue ») et le reste de MC18-COORD-3 (câblage de la fermeture dans `main.ts` sans test) : prochain passage de la coordination. MC18-COORD-9 : les nombres des messages de `plan.ts` et `imports/service.ts` (R) seront alignés après l'emploi de la borne par R (demandé à R : MC18-R-5). MC18-COORD-10 : noté (les comptes des messages de commit citeront les fichiers).
- **Coordination `b6eb29a`** (levée sous réserves) : **MC18-XLSX-1 corrigé avant intégration** par la coordination (`53b688e` : seules les lignes de `sheetData` comptent, correctif proposé par le relecteur ; test d'une feuille de 30 lignes suivie de 50 ancrages `xdr:row`, qui échoue sur `b6eb29a` et réussit sur `53b688e`) ; intégré avec ce correctif ; `53b688e` sera relu au prochain moment C avec l'emploi de la borne par R et M (demandé dans les livraisons de ce moment C). MC18-XLSX-2, -3 : prochain passage de la coordination (instruction `<?xml-stylesheet` prise pour la déclaration ; copie de la chaîne évitée). MC18-XLSX-4 : noté.
