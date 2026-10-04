# Vérification ciblée : correctif de la coordination 40cea59 (MC23-L-2)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-10-01**, de 20:50Z à 21:20Z environ (`date -u`).

**Cadre**
- Lecture seule sur le dépôt principal : lectures `git`, et `node scripts/controle/check-overlaps.mjs` lancé dans le dépôt principal (lecture ; la fusion à blanc `git merge-tree --write-tree` ne crée ni branche ni changement de l'arbre ; `git status --short` vide avant et après chaque série). Mutations dans le worktree jetable `$SP/rv25-MLC` (détaché sur `e681b86`), retiré à la fin.
- Redirections : voir le rapport de M (`$SP/gen/mc26/env-MLC.sh`).
- Journaux : `$SP/gen/mc26/COORD/`. Essais : `$SP/gen/mc26/essais-COORD-CO.test.ts.txt`.

**Objet vérifié**
- `40cea59` (19:57:24Z, parent `156efa7`) : `scripts/controle/check-overlaps.mjs` (+7 : `--chantier` rapproché sans tenir compte de la casse des identifiants du registre, puis remplacé par l'identifiant du registre ; inconnu : `throw`, code 2 par le point d'entrée) et `tests/unit/controle-chevauchements-portee.test.ts` (nouveau, 2 tests). Ancêtre de `657dceb` et de `e681b86`, sans modification ultérieure des deux fichiers ni de `overlaps-lib.mjs` [V `git merge-base --is-ancestor`, `git diff --stat 40cea59 657dceb` vide].

## Commandes et résultats exacts

| # | Commande ou parcours | Où | Résultat |
|---|---|---|---|
| 1 | `check-overlaps --chantier <v> --statique` pour `L`, `l`, `K`, `k`, `S`, `s`, `COORD`, `coord`, `Coord`, `cOoRd`, `CTRL`, `ctrl`, `Ctrl` | dépôt principal (`657dceb`) | code 0 ; « Portée : chantier L / K / S / COORD / CTRL » ; L 10 constats, K 3, S 42, COORD 34, CTRL 0 ; **sorties identiques octet pour octet** entre chaque forme et la forme du registre (`COORD/portee.tsv`, `COORD/out-statique_*.txt`) |
| 2 | Mode complet (avec branches) : `--chantier coord` / `COORD`, `ctrl` / `CTRL`, `m` / `M`, `l` / `L` | dépôt principal, 20:56Z à 21:05Z | codes 0 ; COORD 44 constats, CTRL 0, M 5, L 10 ; 0 bloquant ; **sorties identiques** deux à deux (`COORD/full-*.log`, `COORD/co-L.log`, `COORD/co-l.log`) |
| 3 | `--json --statique` avec `l` et `L` | dépôt principal | JSON identiques (10 constats, `meta.Portée` « chantier L ») |
| 4 | Lettres inconnues ou mal formées : `Z`, `LL`, `zz`, `coordination`, `chantier L`, `" L"`, `"L "` | dépôt principal | **code 2**, rien sur la sortie, message « Contrôle des chevauchements : Chantier inconnu : <valeur> (chantiers du registre : A, B, …, S, COORD, CTRL). » |
| 5 | `--chantier ""` (lettre vide), avec et sans `--json` | dépôt principal | **code 0**, « Portée : tous les chantiers », 77 constats : sortie identique à l'absence de `--chantier` (MC24-COORD-2) |
| 6 | `--json --chantier zz` | dépôt principal | code 2, sortie standard vide, message sur la sortie d'erreur (MC24-COORD-3) |
| 7 | `--statique --chantier` (sans valeur) ; `--chantier=L` | dépôt principal | code 2 : « Valeur manquante après --chantier » ; « Option inconnue : --chantier=L » |
| 8 | Autres options : `--base ""`, `--base nexistepas`, `--racine ""`, `--racine /nexiste`, `--registre ""`, `--registre nexiste.md`, `--chantier L --chantier zz`, `--chantier zz --chantier L` | dépôt principal | voir « Autres options » (`COORD/options.txt`) |
| 9 | `npx vitest run --no-cache tests/unit/controle-chevauchements-portee.test.ts tests/unit/controle-chevauchements.test.ts` (dans la série de 39 fichiers du rapport de L) | `e681b86` | réussis (31 tests dans le témoin des mutations) |
| 10 | `python3 COORD/mut-C.py` : 5 mutations, et pour chacune l'outil lancé avec `l`, `L`, `coordination`, `LL` | `rv25-MLC` | **3 détectées sur 5** ; `git status --short --untracked-files=no` vide après chacune (`COORD/mut.log`, `COORD/mut.json`) |
| 11 | `--statique --json` sans portée : responsables des constats | dépôt principal | 77 constats ; responsables A, COORD, E, F, G, K, L, M, N, O, P, Q, R, S ; **1 constat sans responsable** (`RESPONSABLE_MANQUANT`, information : « UC18.capacite-reference … état « abandonné » ») |

## Points de la relance

| Point | État | Preuve |
|---|---|---|
| `--chantier` insensible à la casse, lettres de chantier | **fait** [V] | Commandes 1 à 3 : `l`, `k`, `s`, `m` donnent exactement le rapport de `L`, `K`, `S`, `M`, en mode statique, complet et `--json` |
| Identifiants du registre `COORD`, `CTRL`, casse mixte | **fait** [V] | `coord`, `Coord`, `cOoRd` = `COORD` (34 constats statiques, 44 complets) ; `ctrl`, `Ctrl` = `CTRL` ; sorties identiques |
| Lettre inconnue refusée (code 2) | **fait** [V] | Commande 4 : 7 valeurs, code 2, message qui liste les identifiants du registre ; aucune sortie partielle |
| Espaces | **refus** (code 2) [V] | `" L"` et `"L "` refusés, non rognés : sûr ; commodité possible (MC24-COORD-4) |
| Lettre vide | **acceptée en silence** [V] | `--chantier ""` = contrôle de tous les chantiers, code 0 (MC24-COORD-2) ; aucun constat écarté (rapport plus large), mais valeur non reconnue acceptée |
| `--json` | **fait** ; refus hors JSON [V] | `l` = `L` en JSON ; lettre inconnue : sortie vide, code 2 (MC24-COORD-3) |
| Aucun constat n'est plus écarté en silence | **fait** pour la casse [V] ; une exclusion de conception notée | Aucune forme de casse ne réduit le rapport (commandes 1 à 3) ; aucune lettre inconnue ne donne un rapport vide (commande 4). Par conception, une portée garde les constats dont le chantier est responsable et ceux du registre (`REGISTRE_*`) : le seul constat sans responsable (information `RESPONSABLE_MANQUANT`) n'apparaît dans aucun contrôle par chantier, seulement dans le contrôle d'ensemble (MC24-COORD-5) |
| Test `controle-chevauchements-portee.test.ts` et mutations | **fait en partie** | [V] 2 tests (minuscule = majuscule, inconnue refusée). CM1, CM2, CM3 détectées ; **CM5 non détectée** : un filtre qui écarte **tous** les constats, en minuscule comme en majuscule, passe le test (MC24-COORD-1) ; CM4 (rapprochement par préfixe) non détectée |
| `check-overlaps --chantier L` sur l'assemblage | **propre** [V] | 0 bloquant nouveau, 0 connu, 10 « à examiner » ; identique avec `l` (voir le rapport de L) |

### Autres options : valeur non reconnue acceptée en silence ?

| Option | Résultat [V commande 8] | Appréciation |
|---|---|---|
| `--base nexistepas` | code 2, « branche d'assemblage introuvable (nexistepas) » | refus explicite |
| `--base ""` | code 0, assemblage de la coordination pris par défaut (`origin/claude/cool-curie-c6snmd 657dceb`) | **valeur vide acceptée en silence** (même forme que `--chantier ""`) ; la ligne « Assemblage » du rapport la montre |
| `--racine ""` | code 0, dossier courant | valeur vide acceptée en silence ; sans effet s'il est lancé à la racine |
| `--racine /nexiste` ; `--registre nexiste.md` | code 2, « registre introuvable » | refus explicite |
| `--registre ""` | code 2, « EISDIR: illegal operation on a directory, read » | refus, message technique |
| `--chantier L --chantier zz` ; `--chantier zz --chantier L` | code 2 ; code 0, portée L | la dernière valeur l'emporte : `zz` est ignoré en silence quand il précède une valeur valide |
| `--chantier=L`, valeur manquante | code 2 | refus explicite |

Aucune autre option ne réduit le rapport en silence ; les valeurs vides de `--chantier`, `--base` et `--racine` sont prises pour l'absence de l'option (MC24-COORD-2).

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC24-COORD-1 | **mineur** (couverture du test ; le correctif lui-même est exact) | **Le test ne vérifie pas que la portée garde les constats du chantier.** Il compare la sortie en minuscule à celle en majuscule ; une régression qui écarte tous les constats dans les deux cas passe. [V] CM5 (`inScope(findings, opts.scope.toLowerCase())`) : 31 tests réussis, alors que l'outil rend 0 constat pour `L` comme pour `l` (10 sans mutation), portée affichée « chantier L », code 0 — exactement la classe de défaut de MC23-L-2. CM4 (rapprochement par préfixe : `LL` vaut L, `coordination` vaut **C**) passe aussi | Ajouter : `lower.findings.length > 0` et égal au nombre de constats du contrôle sans portée dont `owners` contient `L` (plus les `REGISTRE_*`) ; une lettre de deux caractères (`LL`) et `coordination` refusées |
| MC24-COORD-2 | mineur (valeur non reconnue acceptée) | `--chantier ""` donne le contrôle de tous les chantiers, code 0 ; `--base ""` prend l'assemblage par défaut ; `--racine ""` le dossier courant [V commandes 5 et 8]. Aucun constat écarté (rapport plus large ou identique), mais un script qui passe une variable vide (`--chantier "$LETTRE"`) n'est pas averti. La ligne « Portée : tous les chantiers » le montre | Refuser une valeur vide (`value()` : `if (!v.trim()) throw …`), code 2 |
| MC24-COORD-3 | information | Avec `--json`, une lettre inconnue ne produit aucun JSON (sortie vide, message sur la sortie d'erreur, code 2) [V commande 6]. Le code 2 suffit à un appelant attentif | Facultatif : en `--json`, écrire `{ "verdict": "vérification incomplète", "incomplete": ["Chantier inconnu : …"] }` |
| MC24-COORD-4 | information | Espaces non rognés : `" L"` refusé (code 2) [V]. Sûr ; `coordination` (que le registre reconnaît pour `COORD` dans ses tableaux, `ownerId`) est refusé en ligne de commande [V] | Facultatif : `trim()` ; accepter les mêmes formes que `ownerId` |
| MC24-COORD-5 | information (conception) | Un contrôle par chantier n'affiche pas les constats sans responsable (aujourd'hui un seul, de gravité « information ») ni ceux des autres chantiers [V commande 11, `overlaps-lib.mjs:814-817`]. C'est le sens de la portée ; le contrôle d'ensemble les montre | Aucune, ou une ligne « N constats hors portée » dans le rapport |
| MC24-COORD-6 | information | La dernière valeur de `--chantier` l'emporte : `--chantier zz --chantier L` ignore `zz` en silence [V commande 8] | Facultatif : refuser une option répétée |

## Mutations

Détecteurs : `controle-chevauchements-portee`, `controle-chevauchements` (témoin : 31 réussis). Restauration par `git checkout -- scripts` ; `git diff --quiet` vrai et `git status --untracked-files=no` vide après chacune. Pour chaque mutation, l'outil est aussi lancé (`--statique`) avec `l`, `L`, `coordination`, `LL`.

| Mutation | Lieu | Effet sur l'outil | Résultat |
|---|---|---|---|
| CM1 : comparaison sensible à la casse | `check-overlaps.mjs:139` | `l` refusé (code 2) | **détectée** (« Chantier inconnu : l ») |
| CM2 : lettre inconnue gardée telle quelle, sans refus | `:140-141` | `coordination`, `LL` : code 0, 0 constat (contrôle vide en silence) | **détectée** (« expected [Function] to throw ») |
| CM3 : lettre reconnue non remplacée par celle du registre | `:141` | `l` : « Portée : chantier l », 0 constat | **détectée** (« to contain 'Portée : chantier L' ») |
| CM4 : rapprochement par préfixe | `:139` | `LL` → L ; `coordination` → **C** (0 constat), code 0 | **non détectée** (MC24-COORD-1) |
| CM5 : filtre des constats sur la lettre en minuscule | `:228` | `L` et `l` : 0 constat, « Portée : chantier L », code 0 | **non détectée** (MC24-COORD-1) |

**3 détectées sur 5.** La mutation annoncée par le commit (« minuscule et majuscule donnent le même rapport ; mutation détectée ») correspond à CM1 ou CM3 : conforme.

## Vérité du compte rendu

- Message de `40cea59` : « `--chantier l` écartait tout constat en silence (verdict « aucun chevauchement », code 0) : la lettre est maintenant rapprochée de celles du registre sans tenir compte de la casse, et une lettre inconnue est refusée avec un message (code 2). Test : minuscule et majuscule donnent le même rapport ; mutation détectée. » : **conforme** [V commandes 1 à 4, CM1, CM3].
- Suites de la revue MC23-L (« MC23-L-2 … corrigé (`40cea59`) : … test et mutation ») et texte commun des relances LIV-20261001-2015 (« l'outil reconnaît désormais la lettre quelle que soit la casse ; une lettre inconnue est refusée ») : **conformes**.
- Registre CH-45 et relance de L : « la ligne … était entrée au moment C MC22 parce que la coordination avait lancé le contrôle en minuscule » : explication cohérente avec le défaut corrigé ; non vérifiable ici [H].

## Verdict : levée sous réserves

Le correctif est exact : la lettre est reconnue quelle que soit la casse pour les chantiers A à S, `COORD` et `CTRL`, en mode statique, complet et `--json`, avec des rapports identiques octet pour octet ; toute lettre inconnue ou mal formée est refusée (code 2) ; aucune forme de casse ne réduit plus le rapport ; `check-overlaps --chantier L` est propre sur l'assemblage.

Réserves (mineures, aucune bloquante) :
- MC24-COORD-1 : le test ne vérifie pas que la portée garde les constats du chantier (CM5, qui écarte tout constat, passe ; CM4 aussi) ;
- MC24-COORD-2 : une valeur vide de `--chantier` (et de `--base`, `--racine`) est acceptée en silence (rapport plus large, jamais plus étroit).

Informations : MC24-COORD-3 à COORD-6. Le fichier relève de la coordination (un responsable à la fois) ; aucune décision n'est prise ici.

## Suites données par la coordination (2026-10-01)

- **Intégré** (`40cea59`, « levée sous réserves ») : lettre du chantier insensible à la casse, lettre inconnue refusée ; rapports identiques octet pour octet en majuscule et en minuscule.
- **MC24-COORD-1 et -2 (mineurs) : corrigés par la coordination** (`17c0e1f`) : test qui vérifie qu'un contrôle restreint à un chantier garde ses constats (mutation CM5 désormais détectée), lettre partielle refusée (CM4) ; valeur vide refusée pour `--chantier`, `--base`, `--racine`, `--registre` (code 2). À relire au prochain moment C. Notés : `--json` sans JSON pour une lettre inconnue (message d'erreur seul), option répétée qui garde la dernière valeur.
