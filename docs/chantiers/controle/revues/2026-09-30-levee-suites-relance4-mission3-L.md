# Vérification ciblée de levée : suites de la relance 4 de la mission 3 du chantier L (LIV-20260930-1040-L)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-30.** Travail fait de 14:10Z à 14:41Z, en lecture seule sur le dépôt principal : ni commit, ni push, ni checkout, ni écriture dans ses fichiers ; aucun `git fetch` (têtes lues par `git ls-remote`). `git status` du dépôt principal était vide à la fin.

Un worktree `lev7-LG` restait d'une tentative interrompue (`e4b3b5f`, fusions L puis G, `git status` propre). Je l'ai retiré à 14:10Z (`git worktree remove --force`, puis `prune`). [H] La machine avait redémarré vers 13:58Z (`uptime` : 14 min à 14:13Z).

Le travail s'est fait dans un worktree jetable neuf, `$SP/lev7-LG`, créé sur `d8ea387` avec un lien vers `$SP/wt-ec25/node_modules`. J'y ai fusionné L, puis G, dans cet ordre. À 14:41:12Z, j'ai supprimé le lien et retiré le worktree (`git worktree remove --force`, puis `git worktree prune`). La cible `wt-ec25/node_modules` est intacte (260 entrées).

Les essais n'ont pas été versionnés. Leur copie est dans `$SP/essais-mc7-LG.test.ts.txt`, avec le script des mutations, les mesures et les relevés. La partie G de ce rapport utilise le même worktree.

La machine était chargée par d'autres relecteurs : charge de 2,1 à 19,5 sur 4 cœurs.

**Têtes vérifiées**
- Chantier L (`origin/claude/chantier-l-formats`) : **`05c914c`** au début (14:10Z) et à la fin (14:41Z), vérifié par `git ls-remote`. Commits non intégrés, sur la base commune `561a63e` :
  - `bdc5e68` (2026-09-30 10:50:05Z) : fixture, test, fiche ;
  - `05c914c` (10:50:14Z) : compte rendu.
- Assemblage (`origin/claude/cool-curie-c6snmd`) :
  - **`d8ea387`** au début ;
  - **`e9875fa`** à la fin (14:36:45Z, « Moment A de la vague 7 »). Ce commit touche 23 fichiers, dont **aucun fichier de L ni de G** (vérifié par `git diff --name-only d8ea387 e9875fa`).
- Fusion à blanc : `d8ea387` + `git merge --no-edit origin/claude/chantier-l-formats` donne `904bb9b`, **sans conflit**. Elle touche 3 fichiers (+62 −4) :
  - `docs/chantiers/L-formats.md` ;
  - `tests/fixtures/formats/timing-alloc.ts` ;
  - `tests/unit/formats-mission3-relance2.test.ts`.
- Assemblage d'essai de la coordination : `wt-mc7` `c08f9af` (14:03:53Z). Il contient L `05c914c` : second parent de `9d68ea2`.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `git merge --no-edit origin/claude/chantier-l-formats` | lev7-LG, sur `d8ea387` | Fusion `904bb9b`, sans conflit, 3 fichiers (voir ci-dessus). |
| `node scripts/controle/check-overlaps.mjs --chantier L` | lev7-LG (assemblage lu : `d8ea387`) | Sortie 0. Bloquants nouveaux 0, déjà connus 0, à examiner 0, informations 0.<br>Note : « L : `05c914c`, base commune `561a63e`, 2 commit(s) non intégré(s) ».<br>**« Verdict : aucun chevauchement trouvé »**. |
| `npm run typecheck` ; `npm run lint:boundaries` | lev7-LG (L et G fusionnés, sans les essais) | Sortie 0 (14 s). « Frontières d'architecture : conformes. » |
| `npx vitest run tests/unit/formats-robustesse-8.test.ts tests/unit/formats-robustesse-7.test.ts tests/unit/formats-mission3-relance2.test.ts` | lev7-LG, 14:14Z, charge de 4,8 à 8,9 | **3 fichiers réussis ; 38 tests réussis sur 38** (52,4 s) : `-7` 17, `-8` 12, `mission3-relance2` 9 (8 + le nouveau test LL5-2). |
| Copie instrumentée du premier bloc de `-8` (`zz-lev7-l-8instr`), témoin T0. Mêmes assertions, avec relevé de la bombe, des références d'avant et d'après, du facteur avec et sans plafond, et de la borne | lev7-LG, 14:16Z, charge de 5,5 à 6,2 | **7 réussis sur 7**.<br>– Références d'avant de 90 à 158 ms, d'après de 108 à 178 ms : **plafond jamais atteint** (après ≤ 1,2 × avant) ;<br>– bombes de 1,6 à 6,2 s ;<br>– bornes de 21,6 à 35,6 s ;<br>– marge de 5,3 à 18,2.<br>Essai d'`allocFactor` sur 20 000 cas au hasard : toutes les propriétés vérifiées ; rapport au pire entre la borne avec la mesure d'après et celle avec la seule mesure d'avant : **1,5000**. |
| La même copie, témoin T1 | lev7-LG, 14:40Z, **charge de 18,1 à 19,5** | **7 réussis sur 7**.<br>– Facteurs de 2,86 à 4,13 ; plafond jamais atteint ;<br>– bombes de 2,6 à 10,6 s ;<br>– bornes de 42,9 à 62,0 s ;<br>– **marge de 5,15 à 16,2**. |
| `npx vitest run tests/unit/formats-*.test.ts tests/integration/formats-*.test.ts tests/integration/documents-export-vues.test.ts` | lev7-LG, 14:37Z, charge de 12,4 à 19,5 | **26 fichiers réussis ; 449 tests réussis, 3 ignorés (452)**, 170,8 s. `-8` passe ici une seconde fois, sous forte charge. |
| `npm run formats:matrice` | lev7-LG, 14:36Z | 10 tests réussis, sortie 0. `docs/formats/MATRICE.md` a été réécrite à 14:36:45Z, et `git status` n'a montré que mes deux essais non suivis : **la matrice ne change pas** (la version versionnée est identique à sa régénération). |
| Dossiers `bombe-*` dans `/tmp` | système | 60 avant (14:14Z), tous datés du 2026-09-29 entre 22:56Z et 23:32Z. **Liste identique** à 14:41Z (`diff` vide), après environ 12 passages de `-8` ou de sa copie. Aucun dossier `zz-lev7-8-*` ni `formats-robustesse-8-*` restant. |
| Mutations (`$SP/lev7LG/mutations.py`) | lev7-LG | Voir « Mutations ». `git status --untracked-files=no` propre après chacune (12 sur 12). |
| Journal de la coordination `$SP/mc7-verify.log` (fini à 14:12:20Z) | `wt-mc7` `c08f9af` (cinq branches, dont L `05c914c`) | **`exit=0`**.<br>– typecheck ; frontières conformes ; `--statique` : 0 bloquant, 5 informations (CH-33, CH-08, hors L et G), « aucun chevauchement trouvé » ;<br>– Vitest : **156 fichiers réussis, 1 ignoré ; 1 886 tests réussis, 7 ignorés** (150,0 s) ;<br>– E2E : **76 réussis, 1 ignoré** (5,2 min), dont `formats.spec` et `documents-export-vues.spec`. |

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LL5-1 | **levé** | [V] La fiche contient une nouvelle section, « Limite chiffrée des bornes de temps des bombes de `formats-robustesse-8` ». Ses chiffres sont ceux de la revue :<br>– « à la charge 7 à 10, un ralentissement du plan de 8 à 20 s à l'horloge (MS8, MS12, MS20) n'est pas détecté (bombes de 22,0 à 26,6 s sous MS20, pour des bornes de 27,5 à 38,4 s) » ;<br>– « MC20i est détecté 6 fois sur 6, MC8i ne l'est pas » ;<br>– retrait du plan détecté par le manque de mémoire, par la borne relative de `-7` et par le délai de 120 s.<br>Le plafond de LL5-2 ne peut qu'abaisser les bornes (`min(après, 1,5 × avant) ≤ après`) : la limite écrite reste donc valable. Précision : voir LL6-3. |
| LL5-2 | **levé** | [V] `allocFactor` vaut `Math.max(1, Math.max(beforeMs, Math.min(afterMs, AFTER_CAP * beforeMs)) / ALLOC_NOMINAL_MS)`, avec `AFTER_CAP = 1.5`.<br>L'en-tête de `timing-alloc.ts` est corrigé : « Son **code** est indépendant du produit (aucun import), mais la mesure « d'après » se fait dans le tas que laisse le produit … l'état du tas laissé par le produit ne peut agrandir la borne que de 1,5 fois au plus ». Le test LL5-2 est ajouté ; LA1 à LA7 sont détectées.<br>**Effet mesuré** :<br>– **MO1i** (fuite de 1 500 000 objets dans le plan) : le plafond joue sur 2 cas sur 6. Pour docx 200, avant 131 ms et après 254 ms : facteur 2,61 au lieu de 3,39, borne **39,2 s au lieu de 50,8 s**. Pour pptx 200 : 2,72 au lieu de 3,00 ;<br>– **MOC20i** (même fuite, plus un travail qui alloue d'environ 20 s) : **détectée 6 fois sur 6**. Pour odt 200, bombe de 57,7 s contre une borne de 49,0 s ; **sans le plafond, la borne aurait été de 58,2 s, et ce cas n'aurait pas été détecté**.<br>La garantie « 1,5 fois au plus » vaut par rapport à la mesure d'avant. Celle-ci est prise après le chargement des modules du produit. **MO2i** (1 500 000 objets gardés au chargement du module `wordml.ts`) ne l'a pas gonflée de façon visible : de 84 à 182 ms, contre 90 à 158 ms au témoin T0. |
| LL5-3 | **levé** | [V] L'intertitre est devenu « 2026-09-29T23:59Z — Relance 4 de la mission 3 : compte rendu ». Il est contenu dans `bc1472e`, daté de 23:59:14Z. |
| LL5-4 | **levé** (assemblage) | [V] Le `verify` de la coordination sur `c08f9af`, qui contient L `05c914c`, se termine par `exit=0`, E2E compris (ligne ci-dessus). |

## Nouveaux constats (identifiants LL6-1…)

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LL6-1 | information | [V] Le plafond limite aussi le suivi d'une **charge qui monte pendant la bombe**, pas seulement l'effet d'une fuite. Sous MC20i, sans fuite, docx 200 relève : avant 145 ms, après 299 ms, soit un facteur de 2,90 au lieu de 3,99.<br>La fiche n'écrit que l'effet sur la fuite (« le plafond de 1,5 laisse un produit qui garde de la mémoire agrandir la borne de 1,5 fois au plus »).<br>Le risque de faux échec sur le produit sain est très faible, et je ne l'ai pas observé. Sur 12 cas de témoin, à la charge 5,5 à 19,5 :<br>– le plafond n'a jamais été atteint ;<br>– la marge a été d'au moins 5,1 ;<br>– la borne ne descend jamais sous 15 s, pour des bombes saines de 10,6 s au plus. | Facultatif : ajouter une phrase à la limite (« une charge qui monte de plus de 1,5 fois pendant la bombe n'est suivie que jusqu'à 1,5 fois ; la borne garde le plancher de 15 s ») à la prochaine relance de L. |
| LL6-2 | information (horodatage) | [V] L'intertitre « 2026-09-30T10:51Z — Suites de la relance 4 : compte rendu » figure dans le commit `05c914c`, daté de **10:50:14Z** : l'heure écrite est postérieure de 46 s au commit qui la contient. C'est le même type d'écart que LL5-3, en beaucoup plus petit. L'accusé « 10:42Z » est cohérent avec le tir (10:41:50Z). | Écrire 10:50Z à l'occasion d'une prochaine modification de la fiche. Rien d'autre. |
| LL6-3 | information (précision des chiffres) | [V] « Au repos, la borne vaut 15 s (facteur 1,00 à 1,13 mesuré par L) » : avec un facteur de 1,13, la borne vaut 17 s. Il faudrait écrire « de 15 à 17 s ».<br>[V] « MC20i est détecté 6 fois sur 6 » est le relevé de la revue précédente, à sa charge. À la charge 11 à 15, je relève **5 fois sur 6** : pptx 200 n'est pas détecté (bombe de 40,9 s pour une borne de 51,9 s). C'est cohérent avec le compromis LL5-1, déjà accepté par la coordination. | Facultatif : « de 15 à 17 s » et « à la charge de la revue ». |

## Mutations

Suites utilisées : `tests/unit/formats-mission3-relance2.test.ts` (qui contient le test LL5-2) pour LA0 à LA7 ; pour les mutations suffixées `i`, la copie instrumentée du premier bloc de `-8`, dont les assertions sont identiques. Chaque fichier muté a été restauré, et `git status` était propre après chaque mutation.

| Mutation | Fichier | Résultat |
|---|---|---|
| LA0 : témoin | — | vert : 9 réussis |
| LA1 : plafond retiré (compte rendu de L : « mutation (plafond retiré) détectée ») | `timing-alloc.ts` | **détectée** (1 échec : 3,07 attendu 2,28) |
| LA2 : plafond relatif à la durée nominale au lieu de la mesure d'avant | `timing-alloc.ts` | détectée (1) |
| LA3 : `Math.min` remplacé par `Math.max` | `timing-alloc.ts` | détectée (1) |
| LA4 : `AFTER_CAP = 2` | `timing-alloc.ts` | détectée (1) |
| LA5 : mesure d'avant ignorée | `timing-alloc.ts` | détectée (1) |
| LA6 : plancher de 1 retiré | `timing-alloc.ts` | détectée (1) |
| LA7 : `AFTER_CAP = 1` | `timing-alloc.ts` | détectée (1) |
| MO1i : 1 500 000 objets gardés par le plan (fuite sans ralentissement) | `wordml.ts` | non détectée, ce qui est attendu (tas de 254 à 330 Mo). Le plafond joue sur 2 cas (LL5-2). |
| MO2i : 1 500 000 objets gardés au chargement du module | `wordml.ts` | non détectée, ce qui est attendu. Mesure d'avant non gonflée de façon visible. |
| MOC20i : fuite, plus un travail qui alloue d'environ 20 s au nominal | `wordml.ts` | **détectée 6 sur 6** (charge 9,4 à 17,5) ; le plafond est décisif pour odt 200 |
| MC20i : travail qui alloue d'environ 20 s, sans fuite | `wordml.ts` | **détectée 5 sur 6** (charge 11 à 15) ; pptx 200 non détecté (LL6-3) |

**Bilan.**
- Sur les tests de L : **7 mutations détectées sur 7** (LA1 à LA7).
- Sur la copie instrumentée : 2 sur 2 parmi les mutations qui ralentissent le produit (MOC20i, MC20i). MO1i et MO2i sont des mutations de mesure, qui ne doivent pas être détectées.
- **Total : 9 sur 11**, dont les 2 non détectées sont attendues.

## Vérité du compte rendu

- [V] **Fichiers** : « `tests/fixtures/formats/timing-alloc.ts`, `tests/unit/formats-mission3-relance2.test.ts`, cette fiche » : exact (diff de la fusion). Ces fichiers sont dans l'attribution de L : `tests/fixtures/formats/**` (ligne `FMT.matrice` du registre), tests `formats*` et fiche.
  - « Aucun code du produit, aucune migration, dépendances inchangées » : exact.
  - `check-overlaps` : aucun chevauchement.
- [V] « `allocFactor` plafonne la mesure d'après à 1,5 fois celle d'avant (`AFTER_CAP`) ; cas de la revue (114 ms avant, 230 ms après) : facteur ramené de 3,07 à 2,28 » : exact (171 / 75 = 2,28 ; 230 / 75 = 3,07).
- [V] « En-tête de `timing-alloc.ts` corrigé » : exact.
- [V] « Test unitaire du plafond ; mutation (plafond retiré) détectée » : exact (LA1).
- [V] « `npm run formats:matrice` (aucune différence) » : confirmé.
- [V] « 0 dossier `bombe-*` » : aucun nouveau dossier ; les 60 présents datent d'avant la relance 4.
- [H] « `npm run verify` : sortie 0 … 155 fichiers (1 ignoré), 1 870 tests (7 ignorés), e2e 74 (1 ignoré) » : non rejoué (consigne). 1 870 = 1 869 à `561a63e` + 1 nouveau test, ce qui est cohérent.
  - Délai serré : accusé à 10:42Z, commits à 10:50:05Z et 10:50:14Z, soit 8 minutes pour la fusion, le travail, la matrice et `verify`. C'est plausible sur une machine non chargée, mais non vérifiable ici.
  - Le `verify` de la coordination sur `c08f9af`, qui contient L, est lui vérifié : `exit=0`.
- [V] **Horodatages** : livraison tirée à 10:41:50Z, reçu noté à 10:42Z, travail à 10:50:05Z, compte rendu à 10:50:14Z. L'intertitre « 10:51Z » est postérieur de 46 s (LL6-2). L'accusé n'a pas fait l'objet d'un commit séparé : non demandé à L.
- **Limites écrites** :
  - LL5-1 est chiffrée, et le plafond de LL5-2 est écrit ;
  - LL3-8, les noms `_pos.…` et la conversion LibreOffice y restent ;
  - non écrit : le plafond limite aussi le suivi d'une charge montante (LL6-1, information).

## Verdict

**Levée.**
- LL5-1 est levé : la limite est chiffrée avec les mesures de la revue.
- LL5-2 est levé : l'effet de la mesure d'après est plafonné, 7 mutations sur 7 sont détectées, le plafond joue sous une fuite (MO1i) et il est décisif sur un cas de MOC20i. L'en-tête est corrigé.
- LL5-3 est levé : l'intertitre est corrigé.
- La matrice ne change pas. La fusion se fait sans conflit, aucun chevauchement n'est trouvé, et seuls une fixture, un test et la fiche changent.
- Les témoins sont verts jusqu'à la charge 19,5, et le `verify` de la coordination sur l'assemblage des cinq branches se termine par `exit=0`.
- Les nouveaux points sont des informations (LL6-1 à LL6-3).

## Suites données par la coordination (2026-09-30)

- **Intégration** : suites de la relance 4 de la mission 3 de L (`05c914c`) fusionnées sur `claude/cool-curie-c6snmd`
  par le commit qui publie cette vérification, avec N, G et K ; `npm run verify` sur l’assemblage (N, L, G, K, règle d’automatisation `36cdf33`) : vitest 1 886 tests réussis, 7 ignorés (156 fichiers, 1 ignoré) ; e2e 76 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0. La matrice des formats ne change pas.
- **Mission 3 de L** : réserves toutes levées ; LL6-1 à LL6-3 sont des informations (à reprendre à la prochaine
  modification de la fiche). Suite : mission 4 (moment A de la vague 7, §4).
