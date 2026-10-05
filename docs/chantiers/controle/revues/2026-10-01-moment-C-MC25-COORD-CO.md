# Vérification ciblée : correctifs de la coordination 17c0e1f et 649b04d (MC24-COORD-1, -2)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-10-01**, de 21:49Z à 22:16Z environ (`date -u`).

**Cadre**
- Lecture seule sur le dépôt principal : lectures `git` seulement. Toutes les exécutions de `check-overlaps` (y compris le mode complet, dont la fusion à blanc `git merge-tree --write-tree` ne crée ni branche ni changement d'arbre) et les mutations ont eu lieu dans le worktree jetable `$SP/rv26-MLC` (détaché sur `7d3abad`), retiré à la fin ; `git status --short` du dépôt principal vide.
- Redirections et écarts du relecteur : voir le rapport de M (`$SP/gen/mc27/env-MLC.sh`).
- Journaux : `$SP/gen/mc27/COORD/`. Essais : `$SP/gen/mc27/essais-COORD-CO.test.ts.txt`.

**Objets vérifiés**
- `17c0e1f` (21:18:01Z, parent `657dceb`) : `scripts/controle/check-overlaps.mjs` (+2 −1 : `value()` refuse une valeur vide ou faite de blancs, `check-overlaps.mjs:44`) ; `tests/unit/controle-chevauchements-portee.test.ts` (+18 −1 : lettre partielle « CO » refusée, `coord` vaut COORD, contrôle de Q qui garde des constats, valeur vide refusée pour quatre options).
- `649b04d` (21:18:52Z) : même test, `findings ?? []` (typage strict).
- Les deux sont ancêtres de `4de4d80` et de `7d3abad`, sans modification ultérieure de `scripts/controle/` ni du test [V `git merge-base --is-ancestor`, `git diff --stat 649b04d 4de4d80` et `4de4d80 7d3abad` vides sur ces chemins]. Seul changement de `scripts/controle/` depuis `657dceb` : `check-overlaps.mjs`.

## Commandes et résultats exacts

| # | Commande ou parcours | Où | Résultat |
|---|---|---|---|
| 1 | `npx vitest run --no-cache` : `controle-chevauchements-portee`, `controle-chevauchements` (dans la série de 39 fichiers du rapport de L) ; seuls (témoin des mutations) | `7d3abad` | réussis ; **33 réussis** pour les deux fichiers (`COORD/mut.json`) |
| 2 | `COORD/cli.sh` : 27 invocations de `node scripts/controle/check-overlaps.mjs` (options documentées, combinaisons, valeurs vides) | `rv26-MLC`, 21:54Z | voir « Invocations » (`COORD/cli.tsv`) |
| 3 | Comparaison avant / après : `check-overlaps.mjs` de `657dceb` (copie non versionnée `scripts/controle/zz-co-657dceb.mjs`, retirée ensuite) et celui de `7d3abad`, sortie complète et code comparés, 20 invocations | `rv26-MLC` | **16 identiques** octet pour octet (sortie et code) ; **4 différentes**, toutes à valeur vide (`COORD/avant-apres.txt`) |
| 4 | `node -e` : constats de `--chantier Q --statique` comparés à ceux du contrôle sans portée dont `owners` contient Q (ou `REGISTRE_*`) | `rv26-MLC` | 42 = 42 ; 77 constats sans portée ; **26 des 42 constats de Q ont un autre premier responsable** (constats `UC_PARTAGE` partagés) |
| 5 | `python3 COORD/mut-C.py` : 6 mutations ; pour chacune, les 2 fichiers de test et l'outil (`--statique --json`) avec `Q`, `q`, `CO`, `coordination`, `LL`, `""`, `"  "` et sans portée | `rv26-MLC` | **5 détectées sur 6** ; `git status --short --untracked-files=no` vide après chacune (`COORD/mut.log`, `COORD/mut.json`) |

### Invocations (commandes 2 et 3)

| Invocation | Code et résultat après (`7d3abad`) | Avant (`657dceb`) |
|---|---|---|
| `--statique` (`npm run lint:overlaps`, garde-fou de `npm run check`) | 0, « Portée : tous les chantiers », 47 à examiner, 30 informations | identique |
| `--json --statique` ; `--json` (complet) | 0 ; JSON, « aucun chevauchement trouvé » | identiques |
| `--sans-git` | 2 (« contrôles de branches non exécutés », voulu) | identique |
| `--aide`, `--help` | 0, en-tête d'usage (696 caractères) | identiques |
| sans option (`npm run overlaps`, complet) | 0, assemblage `origin/claude/cool-curie-c6snmd 4de4d80`, 49 à examiner, 38 informations | identique |
| `--chantier M` / `m` ; `--chantier L` ; `--chantier l --statique` ; `--chantier coord --json --statique` ; `--json --chantier q --statique` | 0 ; « Portée : chantier M / L / COORD / Q » ; 0 bloquant | identiques |
| `--base origin/claude/cool-curie-c6snmd --chantier L` ; `--registre <registre> --statique` ; `--racine . --statique` | 0 ; mêmes rapports que sans l'option | identiques |
| `--chantier zz` ; `--chantier CO` ; `--statique --chantier` (sans valeur) | 2 ; « Chantier inconnu : … » ; « Valeur manquante après --chantier. » | identiques |
| `--chantier ""` ; `--base ""` ; `--racine ""` | **2**, « Valeur manquante après --chantier. / --base. / --racine. », sortie standard vide | **0** (contrôle de tous les chantiers ; assemblage par défaut ; dossier courant) |
| `--registre ""` | **2**, « Valeur manquante après --registre. » | 2, « EISDIR: illegal operation on a directory, read » |
| `--chantier "  "`, tabulation ; `--base` saut de ligne ; `--json --chantier ""` | 2, « Valeur manquante après … » | — |
| `--aide --chantier ""` ; `--chantier "" --aide` | 2, « Valeur manquante après --chantier. » (l'aide n'est pas affichée) | — (MC25-COORD-2) |

## Points de la relance

| Point | État | Preuve |
|---|---|---|
| **MC24-COORD-2** : refuser une valeur vide pour `--chantier`, `--base`, `--racine`, `--registre` (code 2) | **fait** [V] | `check-overlaps.mjs:44` ; commandes 2 et 3 : code 2 et message explicite pour les quatre options, aussi pour des blancs, une tabulation, un saut de ligne ; avant : code 0 pour trois d'entre elles. Test `controle-chevauchements-portee.test.ts:31-36` (vide et deux blancs, quatre options). **CM6** (retour à l'acceptation) et **CM7** (blancs acceptés) **détectées** |
| **MC24-COORD-1** : le contrôle d'un chantier garde ses constats, quelle que soit la casse | **fait en partie** | [V] `controle-chevauchements-portee.test.ts:23-29` : pour Q, constats non vides, égaux en minuscule et en majuscule, pas plus nombreux que sans portée. **CM5** (filtre sur la lettre en minuscule : 0 constat) **détectée** (« expected 0 to be greater than 0 »). Mais le test ne compare pas les constats gardés à ceux attendus : **CM8** (portée réduite au premier responsable : Q passe de 42 à 16 constats, 26 constats partagés écartés en silence, code 0) **non détectée** (MC25-COORD-1) |
| Lettre partielle « CO » refusée | **fait** [V] | Test `:17-21` ; **CM4** (rapprochement par préfixe : `CO` et `coordination` valent C avec 0 constat, `LL` vaut L) **détectée** (« expected [Function] to throw ») |
| `coord` vaut COORD | **fait** [V] | Test `:20` ; commande 2 : « Portée : chantier COORD » |
| Mutations CM4 et CM5 de la revue MC24 détectées ? | **oui, les deux** [V] | Commande 5 |
| Aucune invocation documentée ne casse (`--statique`, `--json`, `--sans-git`, `--aide`) | **conforme** [V] | Commande 3 : les 16 invocations à valeur non vide donnent exactement la même sortie et le même code qu'avant les correctifs ; `npm run check` emploie `--statique` (code 0) |
| `649b04d` (typage) | **sans effet sur les attentes** [V lecture] | `findings ?? []` : seul cas changé, une sortie sans `findings` (aide), qui ferait échouer l'attente « > 0 » : sens sûr |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC25-COORD-1 | **mineur** (couverture du test ; l'outil lui-même est exact) | **Le test vérifie qu'un contrôle par chantier garde des constats, pas qu'il les garde tous.** [V commande 5] CM8 (`inScope` ne garde que les constats dont le chantier est le **premier** responsable) : 33 tests réussis, alors que `--chantier Q` rend 16 constats au lieu de 42 (26 constats `UC_PARTAGE` partagés écartés), « Portée : chantier Q », code 0 : la même classe de défaut que MC23-L-2 (constats écartés en silence), en partiel. CM9 (portée sans effet, rapport élargi) est détectée, mais par le test unitaire d'`inScope` de `controle-chevauchements.test.ts`, pas par le nouveau test. La revue MC24 proposait la comparaison exacte | Comparer l'ensemble : clés « code et message » des constats de `--chantier q` (triées) égales à celles des constats du contrôle sans portée dont `owners` contient Q ou dont le code commence par `REGISTRE_` (42 = 42 aujourd'hui, commande 4) |
| MC25-COORD-2 | information | Une valeur vide placée avec `--aide` empêche l'aide (`--aide --chantier ""` : code 2) ; le message « Valeur manquante après --chantier. » est aussi donné pour une valeur présente mais vide [V commande 2]. Sens sûr | Facultatif : « Valeur vide après … » |
| MC25-COORD-3 | information | Restent en l'état, notés par la coordination à MC24 : `--json` sans JSON pour une lettre inconnue ou une valeur vide (sortie standard vide, code 2) ; option répétée qui garde la dernière valeur ; valeur entourée de blancs (`" L"`) refusée comme lettre inconnue, non rognée [V lecture `check-overlaps.mjs:44, 140`] | Aucune |

## Mutations

Détecteurs : `controle-chevauchements-portee`, `controle-chevauchements` (témoin : 33 réussis). Restauration par `git checkout -- scripts` ; `git diff --quiet` vrai et `git status --untracked-files=no` vide après chacune.

| Mutation | Lieu | Effet sur l'outil (`--statique`) | Résultat |
|---|---|---|---|
| CM4 : rapprochement par préfixe (la valeur commence par un identifiant du registre) | `check-overlaps.mjs:140` | `CO`, `coordination` → « chantier C », 0 constat ; `LL` → L, 10 constats ; code 0 | **détectée** (« lettre inconnue ou partielle ») ; non détectée à la revue MC24 |
| CM5 : filtre des constats sur la lettre en minuscule | `check-overlaps.mjs:229` | `Q`, `q` : 0 constat, « Portée : chantier Q », code 0 | **détectée** (« expected 0 to be greater than 0 ») ; non détectée à la revue MC24 |
| CM6 : valeur vide de nouveau acceptée | `check-overlaps.mjs:44` | `--chantier ""` : code 0, tous les chantiers, 77 constats | **détectée** (« --chantier: expected [Function] to throw ») |
| CM7 : blancs acceptés (`v === ''` au lieu de `v.trim() === ''`) | `check-overlaps.mjs:44` | `--chantier "  "` : « Chantier inconnu », code 2 | **détectée** (message attendu « Valeur manquante ») |
| CM8 : portée réduite au premier responsable | `overlaps-lib.mjs:816` | `Q`, `q` : 16 constats au lieu de 42, code 0 | **non détectée** (MC25-COORD-1) |
| CM9 : portée sans effet (tous les constats gardés) | `overlaps-lib.mjs:816` | `Q` : 77 constats, « Portée : chantier Q » | **détectée** (par `controle-chevauchements.test.ts`, « portée : constats du chantier et défauts de structure du registre ») |

**5 détectées sur 6.** Les trois mutations annoncées par `17c0e1f` (« constats écartés, rapprochement par préfixe, valeur vide acceptée ») correspondent à CM5, CM4 et CM6 : reproduites.

## Vérité du compte rendu

- Message de `17c0e1f` : « Une valeur vide … était prise pour l'option absente : elle est maintenant refusée (code 2). Tests : le contrôle d'un chantier garde ses constats quelle que soit la casse, une lettre partielle (« CO ») est refusée, `coord` vaut COORD ; trois mutations détectées » : **conforme** [V commandes 2, 3, 5], avec la nuance de MC25-COORD-1 (« garde ses constats » : en garde au moins un).
- Suites de la revue MC24-COORD-CO (« test qui vérifie qu'un contrôle restreint à un chantier garde ses constats (mutation CM5 désormais détectée), lettre partielle refusée (CM4) ; valeur vide refusée pour `--chantier`, `--base`, `--racine`, `--registre` (code 2) ») : **conformes** [V], même nuance.
- Message de `649b04d` (« typage strict (constats éventuellement absents) ») : conforme [V lecture].

## Verdict : levée sous réserves

Les correctifs sont exacts : une valeur vide (ou faite de blancs) est refusée avec un message et le code 2 pour `--chantier`, `--base`, `--racine` et `--registre` ; `coord` vaut COORD ; une lettre partielle est refusée ; les mutations CM4 et CM5 de la revue précédente sont maintenant détectées ; toutes les invocations documentées (`--statique`, `--json`, `--sans-git`, `--aide`, mode complet, `--chantier`, `--base`, `--registre`, `--racine`) donnent exactement la même sortie et le même code qu'avant.

Réserve (mineure, non bloquante) : MC25-COORD-1 : le test ne compare pas les constats gardés à ceux attendus ; une portée qui écarte en silence une partie des constats du chantier (CM8 : 26 sur 42 pour Q) passe. Informations : MC25-COORD-2, -3. Le fichier relève de la coordination (un responsable à la fois) ; aucune décision n'est prise ici.

## Suites données par la coordination (2026-10-01)

- **Intégré** (`17c0e1f`, `649b04d`, « levée sous réserves ») : valeur vide refusée pour les quatre options ; CM4, CM5 détectées ; 16 invocations documentées inchangées.
- **MC25-COORD-1 (mineur) : corrigé** (`4bc08b9`) : le test compare l'ensemble exact des constats gardés pour Q à la règle écrite sans l'outil ; la mutation CM8 (portée réduite au premier responsable) est détectée. MC25-COORD-2, -3 : notés.
