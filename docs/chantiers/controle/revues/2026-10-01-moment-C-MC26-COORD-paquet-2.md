# Vérification de levée : correctif de la coordination 8f684bf

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-10-01**, de 23:40Z à 23:47Z environ (`date -u`).

Lecture seule sur le dépôt principal : seules commandes `git worktree add`, `git show`, `git log`, puis `git worktree remove --force` et `prune`. Aucun commit, aucune poussée.

- Worktree jetable `$SP/rv27-paquet2`, détaché sur **`8f684bf`** (23:40:10Z, branche locale `coord-mc26-onglet`, parent `bd7a425`, non relu) ; `node_modules` lié à `$SP/wt-ec25/node_modules`. Worktree retiré à la fin. `$SP/rv27-onglet2` non touché.
- `HOME`, `XDG_*`, `TMPDIR`, `npm_config_cache`, `electron_config_cache` et `ELECTRON_CACHE` redirigés sous `$SP/gen/mc28/` (cache d'Electron : copie, supprimée à la fin, de l'archive 44.4.5 de `/root/.cache/electron`, lue seulement). Aucun parcours Electron lancé.
- Journaux et scripts : `$SP/gen/mc28/P2/` (scripts d'essai de la revue précédente réutilisés : `$SP/gen/mc28/P/essais-asar*.mjs`).
- Diff relu : `git show 8f684bf` : `package.json` (`dist:linux` → `node scripts/dist-linux.mjs`), `scripts/dist-linux.mjs` (nouveau), `scripts/dist-win.mjs`, `scripts/check-package.mjs`, `tests/unit/check-package.test.ts`, `tests/unit/csv-fin-vide.test.ts`.

## Commandes et résultats exacts

| # | Commande ou parcours | Résultat |
|---|---|---|
| 1 | `npx vitest run --no-cache tests/unit/check-package.test.ts tests/unit/csv-fin-vide.test.ts tests/unit/formats-tiers*.test.ts` | **sortie 0**, 3 fichiers, **20 réussis sur 20** (8 + 10 + 2 ; le commit annonce « 18/18 » pour les deux premiers : exact) (`P2/vitest.log`) |
| 2 | `npm run -s typecheck` (code de sortie lu directement) | **sortie 0**, 6,3 s |
| 3 | `df -h /` avant chaque construction | 14 à 15 Go libres |
| 4 | `npm run dist:linux` | **sortie 0**, 8,9 s ; « Paquet release/linux-unpacked : aucun fichier d’essai, racine de app.asar conforme (433 empreintes de tests/ comparées). » (`P2/d1-propre.log`) |
| 5 | `node scripts/check-package.mjs release/linux-unpacked` seul, 3 fois | sortie 0 ; 0,50 / 0,51 / 0,53 s |
| 6 | **Scénario P-3** : après la ligne 4 (dossier `release/linux-unpacked` présent), `npm run dist:linux -- -c.directories.output=release-autre -c.extraFiles=tests/fixtures/formats/tiers` | **sortie 1** : « Paquet release/linux-unpacked refusé : release/linux-unpacked : resources/app.asar absent » ; l'ancien dossier a été supprimé ; les options sont bien arrivées à electron-builder (`release-autre/linux-unpacked/tests` construit) (`P2/d2-p3.log`) |
| 7 | **LM20 par la commande** : `npm run dist:linux -- -c.extraFiles=tests/fixtures/formats/tiers` | **sortie 1**, 6 constats (`.gitattributes`, `COPYING.MPL`, `PROVENANCE.md`, trois `.vsd`) (`P2/d3-lm20.log`) |
| 8 | **LM20 direct** : `npx electron-builder --linux dir --publish never -c.extraFiles=tests/fixtures/formats/tiers` puis `node scripts/check-package.mjs release/linux-unpacked` | construction 0 ; contrôle **sortie 1**, 6 constats |
| 9 | **LM21 et lien** : crochet `afterPack` (fichier non suivi `zz-hook.cjs`, retiré) qui copie un `.vsd` tiers et crée un lien vers `tests/fixtures/formats/tiers`, `npm run dist:linux -- -c.afterPack=./zz-hook.cjs` | **sortie 1** : « resources/doc/exemple.vsd a le contenu de … Visio6TextFieldsWithUnits.vsd » et « resources/doc/tiers : lien symbolique (non suivi ; un paquet n'en contient pas) » (`P2/d5-lm21.log`) |
| 10 | `node P/essais-asar.mjs` et `essais-asar2.mjs` (mêmes essais que la revue précédente, sur le nouveau script) | R3 vide, R4 et R4c tronquées, R4b et R5 en-têtes illisibles, V5 et V5b liens : **tous refusés, sortie 1, message sans trace** ; R1, R2, R5b (20 000 fichiers) : recoupe `@electron/asar` toujours identique ; V1, V1b, V2, V3, V7 : inchangés (hors du risque visé) (`P2/essais-asar.log`) |
| 11 | `node P2/trunc-small.mjs` : ordre des données du paquet réel ; archive dont le dernier fichier fait 39 octets, tronquée de 5 octets | T1 : dernier fichier du paquet réel `package.json`, **339 octets**, fin des données = taille du fichier ; T2 : **aucun constat** (MC26-COORD-P-15) |
| 12 | `node P2/distinct.mjs` : textes distincts des trois tirages du test, générateur de `8f684bf` comparé à un calcul exact en `BigInt` | `;` **18 191**, `,` **18 532**, tabulation **18 491** textes distincts sur 20 000 ; suites **identiques au calcul exact** ; aucune valeur répétée sur 3 000 000 tirages (`P2/distinct.log`) |
| 13 | `python3 P2/mut.py` : 3 mutations, détecteurs unitaires | témoin 23 réussis ; **3 détectées sur 3** (`P2/mut.log`) |
| 14 | MQ4 : `rmSync(OUT…)` retiré de `dist-linux.mjs`, `npm run dist:linux` propre puis scénario P-3 | **sortie 0** sous mutation (dossier périmé validé) ; aucun test unitaire ne la voit (MC26-COORD-P-13) ; fichier remis, `git diff --quiet` vrai |
| 15 | `rm -rf release release-autre dist` ; `git status --short` | vide |
| — | `dist:win` | Non exécutable ici (Wine absent) : lu seulement |

## Points de la relance

| Constat | État | Preuve |
|---|---|---|
| **P-1** (mineur) : générateur du tirage CSV en flottants | **levé** | [V] `csv-fin-vide.test.ts:40-43` et `:95-96` : `(Math.imul(seed, 1103515245) + 12345) & 0x7fffffff`, bits 16 à 30. Commande 12 : 18 191 à 18 532 textes distincts (contre 726 à 1 088), suite égale au calcul exact. Cas `""\t""` ajouté pour la virgule (`:83`). MQ3 (« tabulation toujours séparatrice », ex-MA2) **détectée par 3 tests**, dont l'ancien tirage `;` |
| **P-3** (réserve) : dossier dépaqueté périmé validé | **levé** | [V] `dist-linux.mjs:12` et `dist-win.mjs:13` suppriment le dossier avant electron-builder. Commande 6 : le scénario de la revue est **refusé** (sortie 1). [V] MQ4 : sans cette ligne, le scénario repasse (sortie 0) ; la garde n'est prouvée que par la construction réelle (MC26-COORD-P-13). `dist:win` : même ligne, ordre juste [V lecture] |
| **P-4** (mineur) : liens symboliques ignorés | **levé** | [V] `check-package.mjs:28` (`isSymbolicLink`, avant `isDirectory`), refus `:107-110` ; commande 9 (lien réel posé par un crochet) et V5, V5b : refusés ; test `check-package.test.ts` (lien vers `/etc/hostname`) ; MQ1 détectée. Paquet réel : aucun lien, accepté (commande 4) |
| **P-5** (mineur) : garde-fous non testés | **levé** | [V lecture] nouveau test : entrée de racine `node_modules` et fichier tiers sous `resources/app.asar.unpacked/dist/natif.node`, attendus exacts (`toEqual`) : les mutations MP3 et MP4 de la revue précédente y échoueraient (non rejouées : budget de 4 mutations). Parcours trié par nom (constats stables) |
| **P-6** (mineur) : installateur refusé laissé dans `release/` | **levé** (configuration actuelle) | [V lecture] `dist-win.mjs:37-41` : sur refus, `release/Project-OS-Setup-<version>.exe` et `.blockmap` supprimés, message « Installateur retiré ». Nom égal à `artifactName` de `electron-builder.yml:28`. Non exécuté (Wine). Reste : chemin et nom fixes (MC26-COORD-P-14) |
| **P-7** (information) : options de `npm run dist:linux --` envoyées au contrôle | **levé** | [V] commandes 6, 7, 9 : `node scripts/dist-linux.mjs <options>`, options transmises à electron-builder (`process.argv.slice(2)`, `dist-linux.mjs:13`) et prises en compte |
| **P-8** (information) : archive vide, tronquée, illisible | **levé** | [V] commande 10 : vide → « « dist » absent de la racine » et « « package.json » absent » ; tronquée → « archive tronquée (données de … incomplètes) » ; en-tête tronqué ou de 4 Gio → « app.asar illisible : … » ; sortie 1, sans trace brute. Reste : troncature d'un dernier fichier de moins de 64 octets (MC26-COORD-P-15) |
| P-2, P-9, P-10 (informations) | sans action attendue | — |
| Faux refus du paquet réel | **aucun** | [V] commandes 4 et 14 (préalable) : paquet accepté deux fois ; 72 fichiers, aucun lien symbolique ; 0,5 s |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC26-COORD-P-13 | information (couverture) | **La suppression du dossier périmé (P-3) n'est tenue par aucun test automatique.** [V] MQ4 : la ligne `rmSync(OUT, …)` retirée de `dist-linux.mjs`, le scénario P-3 est de nouveau accepté (sortie 0) ; seule la construction réelle (environ 10 s) le montre | Facultatif : test qui lance `dist-linux.mjs` avec un faux `electron-builder` en tête du `PATH` (ou un contrôle de l'ordre des appels dans le script) |
| MC26-COORD-P-14 | information | **Ce qu'une construction refusée a produit ailleurs reste sur le disque.** [V] commande 6 : `release-autre/linux-unpacked`, avec les fichiers tiers, reste en place (c'est le livrable de la cible `dir`) ; le message (« resources/app.asar absent (paquet incomplet ou asar désactivé) ») ne dit pas que le paquet a été construit dans un autre dossier. [V lecture] `dist-win.mjs:39` ne retire que `release/Project-OS-Setup-<version>.exe` : si `directories.output` ou `artifactName` changent dans `electron-builder.yml`, l'installateur refusé reste. Le refus (sortie 1) tient dans tous les cas | Lire `directories.output` et `artifactName` dans la configuration effective (`getConfig`, comme le test de L), ou refuser un `directories.output` autre que `release` ; dans le message d'absence, citer cette cause possible |
| MC26-COORD-P-15 | information | **La troncature n'est vue que dans un fichier de 64 octets ou plus.** [V] T2 : dernier fichier de 39 octets, archive tronquée de 5 octets : aucun constat (la lecture des fichiers de moins de 64 octets est sautée avant le contrôle, `check-package.mjs:94-96`). Paquet réel : dernier fichier de 339 octets, toute troncature y est vue [V T1] | Comparer la taille du fichier à `dataStart + max(offset + size)` pour tous les fichiers non dépaquetés |

## Mutations

Restauration par `git checkout --` et `git diff --quiet` vrai après chacune ; `git status --short` vide à la fin.

| Mutation | Lieu | Détecteur | Résultat |
|---|---|---|---|
| MQ1 : lien symbolique sauté au lieu d'être refusé | `check-package.mjs:107` | `check-package.test.ts` | **détectée** (« … lien symbolique : refusés (MC26-COORD-P-4, P-5) ») |
| MQ2 : nombre d'octets lus non vérifié | `check-package.mjs:96` | `check-package.test.ts` | **détectée** (« archive absente, illisible, vide ou tronquée … ») |
| MQ3 : tabulation toujours séparatrice dans `blankRest` (ex-MA2) | `csv.ts:162` | `csv-fin-vide.test.ts`, `csv.test.ts` | **détectée** (3 tests : tirage `;`, cas et tirage virgule) |
| MQ4 : dossier dépaqueté non supprimé avant la construction | `dist-linux.mjs:12` | construction réelle du scénario P-3 | **non détectée par les tests** ; la construction réelle l'accepte (sortie 0) (MC26-COORD-P-13) |

**3 détectées sur 3 par les tests unitaires ; MQ4 sans test automatique.**

## Vérité du compte rendu

Message du commit `8f684bf` (23:40:10Z, après la remise de la revue précédente) :
- « essai réel refusé (« app.asar absent ») » pour P-3 : [V] commande 6.
- « les options après « -- » vont de nouveau à electron-builder » : [V] commandes 6, 7, 9.
- « lien symbolique … refusé (paquet réel : aucun) » : [V] commandes 4 et 9.
- « archive vide …, tronquée … ou illisible : constat écrit, sortie 1, sans trace brute » : [V] commande 10 ; nuance : troncature d'un petit dernier fichier non vue (P-15).
- « la mutation « tabulation toujours séparatrice » est détectée » : [V] MQ3.
- « dist:linux réel : accepté ; tests 18/18 ; typage vert » : [V] commandes 1, 2, 4.
- P-6 (« l'installateur produit est retiré ») : [V lecture seulement] (Wine absent).

## Verdict : levée

P-1, P-3, P-4, P-5, P-7 et P-8 sont levés, avec des essais réels :
- le scénario P-3 est refusé ;
- LM20 (par la commande et en direct) et LM21 avec un lien sont refusés ;
- aucun faux refus du paquet réel, contrôle en 0,5 s ;
- le tirage CSV donne environ 18 500 textes distincts, et l'ancienne mutation MA2 est détectée.

P-6 est levé pour la configuration actuelle (lecture seulement, sans Wine). Restent trois informations : P-13 (la garde de P-3 n'est prouvée que par la construction réelle), P-14 (sorties d'une construction refusée faite ailleurs) et P-15 (troncature d'un petit dernier fichier). Aucune décision du propriétaire n'est prise ici.

## Suites données par la coordination (2026-10-01)

- **Intégré** (`8f684bf`, « levée ») avec les autres travaux de la coordination du moment C MC26.
- **Informations** : MC26-COORD-P-13 (la suppression du dossier périmé n'est prouvée que par une construction réelle : à reprendre dans la recette de l'installateur), P-14 (une construction refusée laisse ses fichiers sur le disque ; chemin de l'installateur retiré fixe : à revoir si `directories.output` ou `artifactName` changent ; le refus tient dans tous les cas), P-15 (troncature d'un dernier fichier de moins de 64 octets non vue ; le paquet réel finit par un fichier de 339 octets) : notées, sans correction dans ce moment C.
